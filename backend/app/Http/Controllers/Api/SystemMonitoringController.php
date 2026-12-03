<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\BorrowRequest;
use App\Models\HumasServiceRequest;
use App\Models\EventScheduleRequest;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\PersonalAccessToken;

class SystemMonitoringController extends Controller
{
    private const ONLINE_TIMEOUT_SECONDS = 120;

    private function requireSuperadmin(Request $request): void
    {
        abort_unless(
            $request->user()?->role === 'superadmin',
            403,
            'Hanya Superadmin yang dapat mengakses fitur ini.'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | HEARTBEAT PERANGKAT
    |--------------------------------------------------------------------------
    */

    public function heartbeat(Request $request): JsonResponse
    {
        $token = $request->user()?->currentAccessToken();

        abort_unless(
            $token instanceof PersonalAccessToken,
            401,
            'Sesi perangkat tidak valid.'
        );

        /*
         * Session timeout berdasarkan aktivitas.
         *
         * activity_age_ms hanya dikirim ketika
         * terdapat interaksi pengguna yang baru.
         *
         * Heartbeat biasa tidak memperpanjang token.
         */

        $activity = $request->validate([
            'activity_age_ms' => [
                'nullable',
                'integer',
                'min:0',
                'max:299999',
            ],
        ]);

        if (isset($activity['activity_age_ms'])) {

            $now = now();

            $remainingMilliseconds =
                300000 - (int) $activity['activity_age_ms'];

            $remainingSeconds = (int) ceil(
                $remainingMilliseconds / 1000
            );

            $nextExpiration = $now->copy()
                ->addSeconds($remainingSeconds);

            /*
             * Jangan mengaktifkan kembali token
             * yang sudah kedaluwarsa atau dicabut.
             *
             * Jangan mempersingkat expiration karena
             * request lama dari tab lain.
             */

            $token->newQuery()
                ->whereKey($token->getKey())
                ->where('expires_at', '>', $now)
                ->where('expires_at', '<', $nextExpiration)
                ->update([
                    'expires_at' => $nextExpiration,
                ]);
        }

        DB::table('online_devices')->upsert([

            [
                'token_id' => $token->id,

                'ip_address' => $request->ip(),

                'user_agent' => mb_substr(
                    $request->userAgent() ?? '',
                    0,
                    500
                ),

                'last_seen_at' => now(),
            ]

        ], ['token_id'], [

            'ip_address',

            'user_agent',

            'last_seen_at',

        ]);

        /** @var User $user */
        $user = $request->user();

        return response()->json([
            'success' => true,

            'access' => [
                'id' => $user->id,

                'role' => $user->role,

                'permissions' => array_values(
                    $user->getPermissionList()
                ),

                'stored_permissions' => array_values(
                    $user->getStoredPermissionList()
                ),

                'is_superadmin' =>
                    $user->isSuperadmin(),
            ],
        ])->header(
            'Cache-Control',
            'no-store, private'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | DAFTAR PERANGKAT YANG SEDANG ONLINE
    |--------------------------------------------------------------------------
    */

    public function onlineDevices(Request $request): JsonResponse
    {
        $this->requireSuperadmin($request);

        $currentTokenId = $request->user()
            ?->currentAccessToken()
            ?->id;

        $query = DB::table('online_devices as d')

            ->join(
                'personal_access_tokens as t',
                't.id',
                '=',
                'd.token_id'
            )

            ->join(
                'users as u',
                'u.id',
                '=',
                't.tokenable_id'
            )

            ->where(
                't.tokenable_type',
                (new User())->getMorphClass()
            )

            ->where(
                'd.last_seen_at',
                '>=',
                now()->subSeconds(self::ONLINE_TIMEOUT_SECONDS)
            )

            ->where(function ($query) {

                $query
                    ->whereNull('t.expires_at')
                    ->orWhere('t.expires_at', '>', now());

            });

        $expiration = (int) config('sanctum.expiration');

        if ($expiration > 0) {

            $query->where(
                't.created_at',
                '>',
                now()->subMinutes($expiration)
            );

        }

        $devices = $query

            ->orderByDesc('d.last_seen_at')

            ->get([

                'd.token_id',

                'u.id as user_id',

                'u.name',

                'u.username',

                'u.role',

                'd.ip_address',

                'd.user_agent',

                'd.last_seen_at',

            ])

            ->map(function ($device) use ($currentTokenId) {

                return [

                    'session_id' => (int) $device->token_id,

                    'user_id' => (int) $device->user_id,

                    'name' => $device->name,

                    'username' => $device->username,

                    'role' => $device->role,

                    'ip_address' => $device->ip_address,

                    'user_agent' => $device->user_agent,

                    'last_seen_at' => Carbon::parse(
                        $device->last_seen_at,
                        config('app.timezone')
                    )->toISOString(),

                    'is_current_device' =>
                        (int) $device->token_id ===
                        (int) $currentTokenId,

                    'status' => 'online',

                ];

            })

            ->values();

        return response()->json([

            'success' => true,

            'data' => $devices,

        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | RIWAYAT TINDAKAN SELURUH SISTEM
    |--------------------------------------------------------------------------
    */

    public function actionHistory(Request $request): JsonResponse
    {
        $user = $request->user();

        abort_unless(
            $user instanceof User,
            401,
            'Silakan login terlebih dahulu.'
        );

        abort_unless(
            $user->role === 'superadmin' ||
            $user->hasPermission(
                'monitoring.actions.view'
            ),
            403,
            'Anda tidak memiliki izin melihat Riwayat Tindakan.'
        );

        $validated = $request->validate([

            'search' => 'nullable|string|max:100',

            'service' => 'nullable|string|max:50',

            'page' => 'nullable|integer|min:1',

            'per_page' => 'nullable|integer|min:10|max:100',

        ]);

        $query = DB::table('system_action_logs');

        $search = trim($validated['search'] ?? '');

        if ($search !== '') {

            $query->where(function ($query) use ($search) {

                $query
                    ->where('actor_name', 'like', "%{$search}%")

                    ->orWhere('actor_username', 'like', "%{$search}%")

                    ->orWhere('target_code', 'like', "%{$search}%")

                    ->orWhere('target_id', 'like', "%{$search}%");

            });

        }

        $service = $validated['service'] ?? 'all';

        if ($service !== 'all') {

            $query->where('service', $service);

        }

        $result = $query

            ->orderByDesc('created_at')

            ->orderByDesc('id')

            ->paginate(
                $validated['per_page'] ?? 25
            );

        $result->through(
            fn ($item) => $this->formatAction($item, true)
        );

        return response()->json([

            'success' => true,

            'data' => $result,

        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | RIWAYAT TINDAKAN PADA DETAIL PENGAJUAN
    |--------------------------------------------------------------------------
    */

    public function requestHistory(
        Request $request,
        string $service,
        int $id
    ): JsonResponse {

        $user = $request->user();

        $record = match ($service) {

            'merchandise'
                => Order::findOrFail($id),

            'humas'
                => HumasServiceRequest::findOrFail($id),

            'borrowing'
                => BorrowRequest::findOrFail($id),

            'directorate_schedule'
                => EventScheduleRequest::findOrFail($id),

            default => abort(404),

        };

        if ($service === 'directorate_schedule') {

            $allowed =

                $user->hasPermission(
                    'approval.directorate.view'
                ) ||

                (int) $record->requested_by === (int) $user->id;

        } else {

            $permission = match ($service) {

                'merchandise'
                    => 'approval.merchandise.view',

                'humas'
                    => 'approval.humas.view',

                'borrowing'
                    => 'approval.borrowing.view',

            };

            $allowed =

                $user->hasPermission($permission) ||

                (
                    $user->hasPermission('request.history.view') &&

                    (int) $record->user_id === (int) $user->id
                );

        }

        abort_unless($allowed, 403);

        $services = $service === 'borrowing'

            ? ['borrowing', 'asset_request']

            : [$service];

        $records = DB::table('system_action_logs')

            ->whereIn('service', $services)

            ->where('target_id', (string) $id)

            ->orderByDesc('created_at')

            ->orderByDesc('id')

            ->paginate(25);

        $records->through(
            fn ($item) => $this->formatAction($item, false)
        );

        return response()->json([

            'success' => true,

            'data' => $records,

        ]);
    }

    private function formatAction(
        object $item,
        bool $administrative
    ): array {

        $result = [

            'id' => (int) $item->id,

            'actor_name' => $item->actor_name,

            'actor_role' => $item->actor_role,

            'service' => $item->service,

            'target_id' => $item->target_id,

            'target_code' => $item->target_code,

            'action' => $item->action,

            'created_at' => Carbon::parse(
                $item->created_at,
                config('app.timezone')
            )->toISOString(),

        ];

        if ($administrative) {

            $result['actor_id'] = $item->actor_id;

            $result['actor_username'] = $item->actor_username;

        }

        return $result;
    }
}