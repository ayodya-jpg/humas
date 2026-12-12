<?php

namespace App\Http\Middleware;

use App\Services\ServiceSlaTargets;
use Closure;
use Illuminate\Http\Request;

class ConfirmLateServiceAction
{
    public function handle(Request $request, Closure $next)
    {
        $route = $request->route();

        $controller = class_basename(
            $route->getControllerClass() ?? ''
        );

        $action = $route->getActionMethod();

        $services = [
            'OrderController' => 'merchandise',
            'HumasServiceRequestController' => 'humas',
            'BorrowRequestController' => 'borrowing',
            'EventScheduleRequestController' => 'schedule_request',
            'HumasResultRevisionController' => 'humas',
        ];

        $stage = $action === 'approve'
            ? 'approval'
            : 'service';

        if (
            !isset($services[$controller]) ||
            !in_array(
                $action,
                ['approve', 'complete', 'borrowed', 'resolve'],
                true
            )
        ) {
            return $next($request);
        }

        if (
            $action === 'resolve' &&
            $controller !== 'HumasResultRevisionController'
        ) {
            return $next($request);
        }

        $targets = app(ServiceSlaTargets::class);
        $service = $services[$controller];

        abort_unless(
            $request->user() &&
            $targets->can($request->user(), $service, 'process'),
            403
        );

        $parameter =
            $route->parameter('id') ??
            $route->parameter('scheduleRequest');

        $id = $parameter instanceof
            \Illuminate\Database\Eloquent\Model
                ? $parameter->getKey()
                : $parameter;

        $class = ServiceSlaTargets::SERVICES[$service][0];
        $model = $class::query()->findOrFail($id);

        $service = $targets->service($model);
        $state = $targets->state($model)[$stage];

        if ($state['active'] && $state['overdue'] === true) {
            $token = (string) $request->header(
                'X-SLA-Confirmation',
                ''
            );

            if (!$this->valid($token, $request, $model, $stage)) {
                $calculator = $targets->calculator();
                $target = (int) $state['target_seconds'];
                $actual = (int) $state['actual_seconds'];

                return response()->json([
                    'success' => false,
                    'code' => 'SLA_CONFIRM_REQUIRED',

                    'message' =>
                        'Pengajuan ini telah melewati target SLA. Konfirmasi untuk melanjutkan.',

                    'sla' => [
                        'ticket' => $targets->code($model),

                        'stage' => $stage === 'approval'
                            ? 'Approval'
                            : 'Pelayanan / Pekerjaan',

                        'target' =>
                            $calculator->formatDuration($target),

                        'actual' =>
                            $calculator->formatDuration($actual),

                        'excess' =>
                            $calculator->formatDuration(
                                $actual - $target
                            ),

                        'confirmation' => $this->token(
                            $request,
                            $model,
                            $stage,
                            time() + 600
                        ),

                        'button' => $stage === 'approval'
                            ? 'Tetap Setujui'
                            : 'Tetap Selesaikan',
                    ],
                ], 409);
            }
        }

        return $next($request);
    }

    private function token(
        Request $request,
        $model,
        string $stage,
        int $expiry
    ): string {
        if (!config('app.key')) {
            throw new \RuntimeException(
                'APP_KEY belum dikonfigurasi.'
            );
        }

        $data = implode('|', [
            $request->user()->getKey(),
            $model->getTable(),
            $model->getKey(),
            $stage,
            $model->getRawOriginal('updated_at'),
            $model->getRawOriginal('sla_policy_snapshot'),
            $expiry,
        ]);

        return $expiry . '.' . hash_hmac(
            'sha256',
            $data,
            (string) config('app.key')
        );
    }

    private function valid(
        string $token,
        Request $request,
        $model,
        string $stage
    ): bool {
        if (
            !preg_match(
                '/^([0-9]{10})\.[a-f0-9]{64}$/',
                $token,
                $match
            )
        ) {
            return false;
        }

        $expiry = (int) $match[1];

        return
            $expiry >= time() &&
            $expiry <= time() + 600 &&
            hash_equals(
                $this->token($request, $model, $stage, $expiry),
                $token
            );
    }
}