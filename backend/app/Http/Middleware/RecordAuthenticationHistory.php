<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

class RecordAuthenticationHistory
{
    public function handle(
        Request $request,
        Closure $next,
        string $event = 'login'
    ): Response {

        /*
         * Identitas logout harus diambil sebelum
         * token pengguna dihapus.
         */

        $identity = [];

        if ($event === 'logout') {

            $user = $request->user();

            if ($user) {

                $identity = [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'role' => $user->role,
                ];

            }

        }

        try {

            $response = $next($request);

        } catch (Throwable $error) {

            $status = match (true) {

                $error instanceof ValidationException
                    => 422,

                $error instanceof HttpExceptionInterface
                    => $error->getStatusCode(),

                default => 500,

            };

            $this->record(
                $request,
                $event,
                $identity,
                $status,
                false
            );

            throw $error;

        }

        $httpStatus = $response->getStatusCode();

        $success =
            $httpStatus >= 200 &&
            $httpStatus < 300;

        /*
         * Ambil identitas login yang berhasil.
         * Token tidak disimpan dalam log.
         */

        if (
            $success &&
            method_exists($response, 'getData')
        ) {

            $payload = $response->getData(true);

            $success =
                ($payload['success'] ?? false)
                === true;

            if ($event === 'login' && $success) {

                $user = $payload['data']['user'] ?? [];

                $identity = [
                    'id' => $user['id'] ?? null,
                    'name' => $user['name'] ?? null,
                    'username' => $user['username'] ?? null,
                    'role' => $user['role'] ?? null,
                ];

            }

        }

        $this->record(
            $request,
            $event,
            $identity,
            $httpStatus,
            $success
        );

        return $response;
    }

    private function cleanValue(
        mixed $value,
        int $length
    ): ?string {

        if (!is_string($value)) {
            return null;
        }

        $value = preg_replace(
            '/[\x00-\x1F\x7F]/',
            '',
            $value
        );

        $value = trim($value ?? '');

        return $value !== ''
            ? mb_substr($value, 0, $length)
            : null;
    }

    private function record(
        Request $request,
        string $event,
        array $identity,
        int $httpStatus,
        bool $success
    ): void {

        if (!in_array($event, [
            'login',
            'logout',
        ], true)) {
            return;
        }

        $status = match (true) {

            $success => 'success',

            $httpStatus === 429 => 'blocked',

            $httpStatus === 422 => 'invalid',

            $httpStatus >= 500 => 'error',

            default => 'failed',

        };

        $username =
            $identity['username'] ??
            (
                $event === 'login'
                    ? $request->input('username')
                    : null
            );

        try {

            DB::table(
                'auth_login_histories'
            )->insert([

                'user_id' =>
                    $identity['id'] ?? null,

                'name' =>
                    $this->cleanValue(
                        $identity['name'] ?? null,
                        255
                    ),

                'username' =>
                    $this->cleanValue(
                        $username,
                        100
                    ),

                'role' =>
                    $this->cleanValue(
                        $identity['role'] ?? null,
                        50
                    ),

                'event' => $event,

                'status' => $status,

                'http_status' => $httpStatus,

                'ip_address' =>
                    $this->cleanValue(
                        $request->ip(),
                        45
                    ),

                'user_agent' =>
                    $this->cleanValue(
                        $request->userAgent(),
                        500
                    ),

                'created_at' => now(),

            ]);

        } catch (Throwable $error) {

            /*
             * Kegagalan pencatatan tidak boleh
             * menyebabkan pengguna gagal login.
             */

            report($error);

        }
    }
}
