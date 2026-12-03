<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\SystemActionLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Laravel\Sanctum\PersonalAccessToken;

class DeviceSessionController extends Controller
{
    private const ONLINE_TIMEOUT_SECONDS = 120;

    private const MONITORING_ROLES = [
        'admin',
        'admin_humas',
        'admin_sekpim',
        'user',
    ];

    private const PERMISSION_VIEW =
        'monitoring.devices.view';

    private const PERMISSION_REVOKE =
        'monitoring.devices.revoke';

    /*
    |--------------------------------------------------------------------------
    | GET DEVICE SESSIONS
    |--------------------------------------------------------------------------
    */

    public function index(
        Request $request
    ): JsonResponse {
        $user = $request->user();

        if (!$user) {
            return $this->unauthenticated();
        }

        $currentToken =
            $user->currentAccessToken();

        if (
            !$currentToken instanceof
            PersonalAccessToken
        ) {
            return $this->unauthenticated();
        }

        $currentTokenId =
            $currentToken->getKey();

        $ownScope =
            $request->query('scope') === 'own';

        $canViewAll =
            !$ownScope &&
            $this->canViewAll($user);

        $canRevokeAll =
            !$ownScope &&
            $this->canRevokeAll($user);

        $userMorphType =
            $user->getMorphClass();

        $tokenTable =
            $currentToken->getTable();

        /*
         * Hanya perangkat yang masih mempunyai
         * token Sanctum dan heartbeat aktif.
         */

        $query = DB::table(
            'online_devices as devices'
        )
            ->join(
                $tokenTable . ' as tokens',
                'devices.token_id',
                '=',
                'tokens.id'
            )
            ->join(
                'users',
                'tokens.tokenable_id',
                '=',
                'users.id'
            )
            ->where(
                'tokens.tokenable_type',
                $userMorphType
            )
            ->where(
                'devices.last_seen_at',
                '>=',
                now()->subSeconds(
                    self::ONLINE_TIMEOUT_SECONDS
                )
            )
            ->where(function ($query) {
                $query
                    ->whereNull(
                        'tokens.expires_at'
                    )
                    ->orWhere(
                        'tokens.expires_at',
                        '>',
                        now()
                    );
            });

        /*
         * Hormati pengaturan expiration Sanctum.
         */

        $expiration =
            (int) config(
                'sanctum.expiration',
                0
            );

        if ($expiration > 0) {
            $query->where(
                'tokens.created_at',
                '>',
                now()->subMinutes(
                    $expiration
                )
            );
        }

        /*
         * User biasa dan admin tanpa permission
         * hanya melihat perangkat miliknya sendiri.
         */

        if (!$canViewAll) {
            $query->where(
                'users.id',
                $user->id
            );
        }

        $devices = $query
            ->select([
                'devices.token_id as id',
                'devices.ip_address',
                'devices.user_agent',
                'devices.last_seen_at',

                'tokens.created_at as login_at',

                'users.id as user_id',
                'users.name as user_name',
                'users.username',
                'users.role',
            ])
            ->orderByDesc(
                'devices.last_seen_at'
            )
            ->get()
            ->map(function ($device) use (
                $user,
                $currentTokenId,
                $canRevokeAll
            ) {
                $isCurrent =
                    (string) $device->id ===
                    (string) $currentTokenId;

                $isOwnSession =
                    (string) $device->user_id ===
                    (string) $user->id;

                $canRevoke =
                    !$isCurrent &&
                    (
                        $isOwnSession ||
                        (
                            $canRevokeAll &&
                            (
                                $user->role === 'superadmin' ||
                                $device->role !== 'superadmin'
                            )
                        )
                    );

                return [
                    'id' => $device->id,

                    'user_id' =>
                        $device->user_id,

                    'user_name' =>
                        $device->user_name,

                    'username' =>
                        $device->username,

                    'role' =>
                        $device->role,

                    'ip_address' =>
                        $device->ip_address,

                    'user_agent' =>
                        $device->user_agent,

                    'last_seen_at' =>
                        $this->formatDate(
                            $device->last_seen_at
                        ),

                    'login_at' =>
                        $this->formatDate(
                            $device->login_at
                        ),

                    'is_online' => true,

                    'is_current' =>
                        $isCurrent,

                    'is_own_session' =>
                        $isOwnSession,

                    'can_revoke' =>
                        $canRevoke,

                    'user' => [
                        'id' =>
                            $device->user_id,

                        'name' =>
                            $device->user_name,

                        'username' =>
                            $device->username,

                        'role' =>
                            $device->role,
                    ],
                ];
            })
            ->values();

        return response()->json([
            'success' => true,

            'message' =>
                'Data perangkat berhasil dimuat.',

            'data' => $devices,

            'meta' => [
                'can_view_all' =>
                    $canViewAll,

                'can_revoke_all' =>
                    $canRevokeAll,

                'current_token_id' =>
                    $currentTokenId,
            ],
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | FORCE LOGOUT DEVICE
    |--------------------------------------------------------------------------
    */

    public function destroy(
        Request $request,
        int $id
    ): JsonResponse {
        $user = $request->user();

        if (!$user) {
            return $this->unauthenticated();
        }

        $currentToken =
            $user->currentAccessToken();

        if (
            !$currentToken instanceof
            PersonalAccessToken
        ) {
            return $this->unauthenticated();
        }

        /*
         * Perangkat yang sedang digunakan
         * harus menggunakan logout biasa.
         */

        if (
            (string) $currentToken->getKey() ===
            (string) $id
        ) {
            return response()->json([
                'success' => false,

                'message' =>
                    'Gunakan menu logout untuk mengeluarkan perangkat yang sedang digunakan.',
            ], 422);
        }

        return DB::transaction(
            function () use (
                $user,
                $currentToken,
                $id
            ): JsonResponse {
                /*
                 * Kunci token selama proses revoke.
                 */

                $targetToken =
                    $currentToken
                        ->newQuery()
                        ->whereKey($id)
                        ->where(
                            'tokenable_type',
                            $user->getMorphClass()
                        )
                        ->lockForUpdate()
                        ->first();

                if (!$targetToken) {
                    return response()->json([
                        'success' => false,

                        'message' =>
                            'Perangkat tidak ditemukan atau sudah logout.',
                    ], 404);
                }

                $targetUserId =
                    $targetToken->tokenable_id;

                $isOwnSession =
                    (string) $targetUserId ===
                    (string) $user->id;

                /*
                 * Validasi permission di backend.
                 */

                if (
                    !$isOwnSession &&
                    (
                        !$this->canRevokeAll($user) ||
                        (
                            $user->role !== 'superadmin' &&
                            User::query()
                                ->whereKey($targetUserId)
                                ->value('role') === 'superadmin'
                        )
                    )
                ) {
                    return response()->json([
                        'success' => false,

                        'message' =>
                            'Anda tidak memiliki izin untuk mengeluarkan perangkat tersebut.',
                    ], 403);
                }

                /*
                 * Pastikan token terdaftar sebagai
                 * perangkat pada sistem monitoring.
                 */

                $device = DB::table(
                    'online_devices'
                )
                    ->where(
                        'token_id',
                        $id
                    )
                    ->first();

                if (!$device) {
                    return response()->json([
                        'success' => false,

                        'message' =>
                            'Sesi perangkat tidak ditemukan.',
                    ], 404);
                }

                /*
                 * Hapus data monitoring perangkat.
                 */

                DB::table('online_devices')
                    ->where(
                        'token_id',
                        $id
                    )
                    ->delete();

                /*
                 * Cabut token Sanctum.
                 *
                 * Hanya token perangkat tujuan
                 * yang dihapus, bukan seluruh
                 * token milik pengguna.
                 */

                $targetToken->delete();

                /*
                 * Catat force logout ke Riwayat Tindakan.
                 *
                 * ID sesi digunakan sebagai referensi.
                 * Token autentikasi tidak disimpan ke audit log.
                 */

                $targetUser = User::query()
                    ->find($targetUserId);

                $targetUsername =
                    $targetUser?->username
                    ?: "User #{$targetUserId}";

                $targetReference =
                    "@{$targetUsername} | Sesi #{$id}";

                SystemActionLog::record(
                    actor: $user,
                    service: 'devices',
                    action: 'device_force_logout',
                    targetId: (string) $id,
                    targetCode: $targetReference,
                );

                /*
                 * Catat tindakan setelah transaksi
                 * database berhasil.
                 */

                DB::afterCommit(
                    function () use (
                        $user,
                        $targetUserId,
                        $id
                    ) {
                        Log::info(
                            'Device session revoked.',
                            [
                                'action' =>
                                    'device_force_logout',

                                'actor_user_id' =>
                                    $user->id,

                                'actor_username' =>
                                    $user->username,

                                'target_user_id' =>
                                    $targetUserId,

                                'target_token_id' =>
                                    $id,

                                'performed_at' =>
                                    now()->toIso8601String(),
                            ]
                        );
                    }
                );

                return response()->json([
                    'success' => true,

                    'message' =>
                        'Perangkat berhasil dikeluarkan dari sistem.',

                    'data' => [
                        'id' => $id,

                        'user_id' =>
                            $targetUserId,
                    ],
                ]);
            }
        );
    }

    /*
    |--------------------------------------------------------------------------
    | PERMISSION
    |--------------------------------------------------------------------------
    */

    private function canViewAll(
        User $user
    ): bool {
        if (
            $user->role === 'superadmin'
        ) {
            return true;
        }

        if (
            !in_array(
                $user->role,
                self::MONITORING_ROLES,
                true
            )
        ) {
            return false;
        }

        return $user->hasPermission(
            self::PERMISSION_VIEW
        );
    }

    private function canRevokeAll(
        User $user
    ): bool {
        if (
            $user->role === 'superadmin'
        ) {
            return true;
        }

        if (
            !in_array(
                $user->role,
                self::MONITORING_ROLES,
                true
            )
        ) {
            return false;
        }

        /*
         * Admin harus mempunyai permission
         * melihat dan mengeluarkan perangkat.
         */

        return
            $this->canViewAll($user) &&
            $user->hasPermission(
                self::PERMISSION_REVOKE
            );
    }

    /*
    |--------------------------------------------------------------------------
    | HELPERS
    |--------------------------------------------------------------------------
    */

    private function formatDate(
        mixed $value
    ): ?string {
        if (!$value) {
            return null;
        }

        return Carbon::parse(
            $value
        )->toIso8601String();
    }

    private function unauthenticated(): JsonResponse
    {
        return response()->json([
            'success' => false,

            'message' =>
                'Sesi login tidak valid. Silakan login kembali.',

            'data' => null,
        ], 401);
    }
}