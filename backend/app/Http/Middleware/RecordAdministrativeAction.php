<?php

namespace App\Http\Middleware;

use App\Models\BorrowRequest;
use App\Models\User;
use App\Services\SystemActionLog;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class RecordAdministrativeAction
{
    public function handle(
        Request $request,
        Closure $next
    ): Response {

        $response = $next($request);

        $method = strtoupper($request->method());

        /*
         * Track successful export generation.
         * Never log ordinary GET requests.
         */

        $exportServices = [
            'api/dashboard/export' => 'dashboard',
            'api/dashboard/sla/export' => 'sla',
            'api/calendar/export' => 'calendar',
            'api/admin/action-history/export' =>
                'activity_history',
        ];

        $exportPath = trim(
            $request->path(),
            '/'
        );

        if (
            $method === 'GET' &&
            $response->isSuccessful() &&
            isset($exportServices[$exportPath]) &&
            $request->user() instanceof User
        ) {
            try {

                SystemActionLog::record(
                    actor: $request->user(),
                    service: $exportServices[$exportPath],
                    action: 'exported',
                    targetCode: 'Excel'
                );

            } catch (Throwable $error) {

                report($error);
            }

            return $response;
        }


        if (!in_array($method, [
            'POST',
            'PUT',
            'PATCH',
            'DELETE',
        ], true)) {

            return $response;
        }

        if (!$response->isSuccessful()) {
            return $response;
        }

        $path = trim($request->path(), '/');

        $actor = $request->user();

        if (!$actor instanceof User) {
            return $response;
        }

        $event = $this->resolveAction(
            $path,
            $method
        );

        if (!$event) {
            return $response;
        }

        /*
         * Hanya baca response internal yang diperlukan.
         * Jangan simpan seluruh payload request atau response.
         */

        $payload = method_exists($response, 'getData')

            ? $response->getData(true)

            : [];

        if (

            $response->getStatusCode() !== 204 &&

            ($payload['success'] ?? false) !== true &&
            !(
                $event['service'] === 'calendar_content' &&
                isset($payload['data']['id']) &&
                !isset($payload['success'])
            )

        ) {

            return $response;
        }

        /*
         * Penambahan barang dengan operation key yang
         * sama tidak dicatat ulang.
         */

        if (

            $event['action'] === 'items_added' &&

            ($payload['data']['duplicate'] ?? false)

        ) {

            return $response;
        }

        try {

            $service = $event['service'];

            $targetId = $event['target_id']
                ?? data_get($payload, 'data.id');

            $targetCode = $targetId !== null

                ? "#{$targetId}"

                : null;

            if ($event['action'] === 'items_added' && $targetId) {

                $record = BorrowRequest::find($targetId);

                if ($record) {

                    $service = $record->request_type === 'asset_request'

                        ? 'asset_request'

                        : 'borrowing';

                    $targetCode = $record->borrow_code

                        ?: "BRW-{$targetId}";

                }
            }

            SystemActionLog::record(

                actor: $actor,

                service: $service,

                action: $event['action'],

                targetId: $targetId !== null
                    ? (string) $targetId
                    : null,

                targetCode: $targetCode,

            );

        } catch (Throwable $error) {

            /*
             * Operasi administratif utama sudah berhasil.
             * Kegagalan log dilaporkan ke Laravel log.
             */

            report($error);

        }

        return $response;
    }

    private function resolveAction(
        string $path,
        string $method
    ): ?array {

        if (

            $method === 'POST' &&

            preg_match(
                '~^api/borrow-requests/(\d+)/item-additions$~',
                $path,
                $matches
            )

        ) {

            return [

                'service' => 'borrowing',

                'action' => 'items_added',

                'target_id' => $matches[1],

            ];

        }

        $resources = [

            'api/products' => 'products',

            'api/categories' => 'categories',

            'api/admin/users' => 'users',

            'api/admin/user-profiles' => 'users',

            'api/admin/organizational-units' => 'units',

            'api/admin/service-contacts' => 'contacts',

            'api/event-schedules' => 'calendar',
            'api/calendar-content' => 'calendar_content',
            'api/users' => 'users',

        ];

        foreach ($resources as $prefix => $service) {

            $pattern = '~^' . preg_quote($prefix, '~') .
                '(?:/(\d+))?(?:/status)?$~';

            if (!preg_match($pattern, $path, $matches)) {

                continue;
            }

            $action = match ($method) {

                'POST' => 'created',

                'PUT', 'PATCH' => 'updated',

                'DELETE' => 'deleted',

                default => null,

            };

            if (str_ends_with($path, '/status')) {

                $action = 'status_updated';

            }

            if (!$action) {
                return null;
            }

            return [

                'service' => $service,

                'action' => $action,

                'target_id' => $matches[1] ?? null,

            ];
        }

        if (

            in_array($method, ['PUT', 'PATCH'], true) &&

            in_array($path, [

                'api/humas-settings/service',

                'api/humas-settings/submission-rule',

            ], true)

        ) {

            return [

                'service' => 'settings',

                'action' => 'updated',

            ];

        }

        if (

            $method === 'POST' &&

            $path === 'api/admin/organizational-units/sync-users'

        ) {

            return [

                'service' => 'units',

                'action' => 'units_synchronized',

            ];
        }

        if (

            $method === 'POST' &&

            preg_match(
                '~^api/admin/recovery-requests/([a-f0-9-]+)/decide$~i',
                $path,
                $matches
            )

        ) {

            return [

                'service' => 'recovery',

                'action' => 'recovery_decided',

                'target_id' => $matches[1],

            ];
        }

        if (

            in_array($method, ['PUT', 'PATCH'], true) &&

            $path === 'api/account/profile'

        ) {

            return [

                'service' => 'account',

                'action' => 'profile_updated',

            ];
        }

        if (

            $method === 'POST' &&

            $path === 'api/account/security-question'

        ) {

            return [

                'service' => 'account',

                'action' => 'security_updated',

            ];
        }

        return null;
    }
}