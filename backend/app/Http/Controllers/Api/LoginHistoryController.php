<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Support\Carbon;

class LoginHistoryController extends Controller
{
    public function index(
        Request $request
    ): JsonResponse {

        /*
         * Riwayat autentikasi berisi informasi
         * keamanan sehingga hanya Superadmin
         * yang dapat mengaksesnya.
         */

        abort_unless(
            $request->user()?->role === 'superadmin',
            403,
            'Hanya Superadmin yang dapat melihat riwayat login.'
        );

        $validated = $request->validate([

            'search' => [
                'nullable',
                'string',
                'max:100',
            ],

            'event' => [
                'nullable',
                Rule::in([
                    'all',
                    'login',
                    'logout',
                ]),
            ],

            'status' => [
                'nullable',
                Rule::in([
                    'all',
                    'success',
                    'failed',
                    'blocked',
                    'invalid',
                    'error',
                ]),
            ],

            'start_date' => [
                'nullable',
                'date_format:Y-m-d',
            ],

            'end_date' => [
                'nullable',
                'date_format:Y-m-d',
                'after_or_equal:start_date',
            ],

            'page' => [
                'nullable',
                'integer',
                'min:1',
            ],

            'per_page' => [
                'nullable',
                'integer',
                'min:10',
                'max:100',
            ],

        ]);

        $query = DB::table(
            'auth_login_histories'
        );

        $search = trim(
            $validated['search'] ?? ''
        );

        if ($search !== '') {

            $query->where(function ($subQuery) use (
                $search
            ) {

                $subQuery
                    ->where(
                        'username',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'name',
                        'like',
                        "%{$search}%"
                    )
                    ->orWhere(
                        'ip_address',
                        'like',
                        "%{$search}%"
                    );

            });

        }

        $event =
            $validated['event'] ?? 'all';

        if ($event !== 'all') {

            $query->where('event', $event);

        }

        $status =
            $validated['status'] ?? 'all';

        if ($status !== 'all') {

            $query->where('status', $status);

        }

        if (!empty($validated['start_date'])) {

            $start = Carbon::createFromFormat(
                'Y-m-d',
                $validated['start_date'],
                'Asia/Jakarta'
            )
                ->startOfDay()
                ->setTimezone(
                    config('app.timezone')
                );

            $query->where(
                'created_at',
                '>=',
                $start
            );

        }

        if (!empty($validated['end_date'])) {

            $end = Carbon::createFromFormat(
                'Y-m-d',
                $validated['end_date'],
                'Asia/Jakarta'
            )
                ->addDay()
                ->startOfDay()
                ->setTimezone(
                    config('app.timezone')
                );

            $query->where(
                'created_at',
                '<',
                $end
            );

        }

        $records = $query

            ->orderByDesc('created_at')

            ->orderByDesc('id')

            ->paginate(
                $validated['per_page'] ?? 25
            );

        $records->through(
            function ($item) {

                return [

                    'id' => (int) $item->id,

                    'user_id' => $item->user_id,

                    'name' => $item->name,

                    'username' => $item->username,

                    'role' => $item->role,

                    'event' => $item->event,

                    'status' => $item->status,

                    'http_status' =>
                        (int) $item->http_status,

                    'ip_address' =>
                        $item->ip_address,

                    'user_agent' =>
                        $item->user_agent,

                    'created_at' =>
                        Carbon::parse(
                            $item->created_at,
                            config('app.timezone')
                        )->toISOString(),

                ];

            }
        );

        return response()->json([

            'success' => true,

            'message' =>
                'Riwayat login berhasil dimuat.',

            'data' => $records,

        ]);
    }
}
