<?php

namespace App\Services;

use App\Models\{
    Order,
    HumasServiceRequest,
    BorrowRequest,
    EventScheduleRequest,
    User
};

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class ServiceSlaTargets
{
    public const SERVICES = [
        'merchandise' => [
            Order::class,
            'Merchandise',
            'order_code',
            'approval.merchandise',
        ],

        'humas' => [
            HumasServiceRequest::class,
            'Layanan HUMAS',
            'service_code',
            'approval.humas',
        ],

        'borrowing' => [
            BorrowRequest::class,
            'Peminjaman SEKPiM',
            'borrow_code',
            'approval.borrowing',
        ],

        'asset_request' => [
            BorrowRequest::class,
            'Request Kop, Amplop & Map',
            'borrow_code',
            'approval.borrowing',
        ],

        'schedule_request' => [
            EventScheduleRequest::class,
            'Jadwal Direktorat',
            'request_code',
            'approval.directorate',
        ],
    ];

    public function calculator(): ServiceSlaCalculator
    {
        return new ServiceSlaCalculator(
            config('sla.holidays', []),
            config('app.timezone', 'UTC')
        );
    }

    public function service(Model $model): string
    {
        return match (true) {
            $model instanceof Order =>
                'merchandise',

            $model instanceof HumasServiceRequest =>
                'humas',

            $model instanceof BorrowRequest =>
                $model->request_type === 'asset_request'
                    ? 'asset_request'
                    : 'borrowing',

            $model instanceof EventScheduleRequest =>
                'schedule_request',

            default =>
                throw new \InvalidArgumentException(
                    'Model layanan tidak dikenal.'
                ),
        };
    }

    public function snapshot(string $service): array
    {
        $policy = DB::table('service_sla_policies')
            ->where('service', $service)
            ->first();

        if (!$policy) {
            throw new \RuntimeException(
                'Pengaturan SLA layanan belum tersedia.'
            );
        }

        return [
            'version' => (int) $policy->version,
            'service' => $service,

            'approval_seconds' =>
                $policy->approval_seconds === null
                    ? null
                    : (int) $policy->approval_seconds,

            'service_seconds' =>
                $service === 'schedule_request' ||
                $policy->service_seconds === null
                    ? null
                    : (int) $policy->service_seconds,

            'captured_at' => now()->toISOString(),
        ];
    }

    public function policy(array $item): array
    {
        $snapshot = $item['sla_policy_snapshot'] ?? null;

        return is_array($snapshot)
            ? $snapshot
            : (
                json_decode((string) $snapshot, true)
                ?: []
            );
    }

    public function evaluate(
        array $item,
        array $result
    ): array {
        $policy = $this->policy($item);
        $applicable = $item['service'] !== 'schedule_request';

        $approval = $this->compare(
            $result['approval_seconds'],
            $policy['approval_seconds'] ?? null
        );

        $service = $applicable
            ? $this->compare(
                $result['service_seconds'],
                $policy['service_seconds'] ?? null
            )
            : false;

        return [
            'approval' => $approval,
            'service' => $service,

            'any' =>
                $approval === true || $service === true
                    ? true
                    : (
                        $approval === null ||
                        ($applicable && $service === null)
                            ? null
                            : false
                    ),

            'approval_target' =>
                $policy['approval_seconds'] ?? null,

            'service_target' =>
                $policy['service_seconds'] ?? null,

            'service_applicable' => $applicable,
        ];
    }

    private function compare(
        ?int $seconds,
        mixed $target
    ): ?bool {
        return $seconds === null || !is_numeric($target)
            ? null
            : $seconds > (int) $target;
    }

    public function can(
        User $user,
        string $service,
        string $action = 'view'
    ): bool {
        if (app(\App\Services\ServiceReportAccess::class)->personal($user)) {
            return false;
        }
        return
            isset(self::SERVICES[$service]) &&
            $user->hasPermission(
                self::SERVICES[$service][3] . '.' . $action
            );
    }

    public function code(Model $model): string
    {
        $service = $this->service($model);

        return $model->getAttribute(
            self::SERVICES[$service][2]
        ) ?: (
            AnnualServiceTicket::PREFIXES[$service] .
            '-' . $model->getKey()
        );
    }

    public function path(
        string $service,
        int $id
    ): string {
        return match ($service) {
            'merchandise' =>
                '/admin/orders/' . $id,

            'humas' =>
                '/admin/humas-services/' . $id,

            'borrowing', 'asset_request' =>
                '/admin/borrow-requests/' . $id,

            default =>
                '/admin/director-schedule/requests/' . $id,
        };
    }

    public function state(
        Model $model,
        ?\DateTimeImmutable $at = null
    ): array {
        $item = app(SlaReportService::class)
            ->transactionData($model);

        $calculator = $this->calculator();

        $result = $calculator->calculate(
            $item['service'],
            $item
        );

        $now = $at ?? new \DateTimeImmutable('now');
        $policy = $this->policy($item);
        $stages = [];

        foreach (['approval', 'service'] as $stage) {
            $target = $policy[$stage . '_seconds'] ?? null;

            $start = $result[
                $stage === 'approval'
                    ? 'latest_submitted_at'
                    : 'service_started_at'
            ];

            $end = $result[
                $stage === 'approval'
                    ? 'approved_at'
                    : 'service_finished_at'
            ];

            $active = $stage === 'approval'
                ? $model->status === 'pending'
                : (
                    $item['service'] !== 'schedule_request' &&
                    $start !== null &&
                    $end === null &&
                    !in_array(
                        $model->status,
                        [
                            'pending',
                            'revision',
                            'rejected',
                            'cancelled',
                        ],
                        true
                    )
                );

            $seconds = $active
                ? $calculator->workingSeconds(
                    $start
                        ? new \DateTimeImmutable(
                            $start,
                            new \DateTimeZone('Asia/Jakarta')
                        )
                        : null,
                    $now
                )
                : $result[$stage . '_seconds'];

            $stages[$stage] = [
                'active' => $active,
                'target_seconds' => $target,
                'actual_seconds' => $seconds,
                'overdue' => $this->compare($seconds, $target),
            ];
        }

        return $stages;
    }

    public function refreshTicket(Model $model): void
    {
        $service = $this->service($model);

        foreach ($this->state($model) as $stage => $state) {
            $key = [
                'service' => $service,
                'ticket_id' => $model->getKey(),
                'stage' => $stage,
            ];

            if (
                $state['active'] &&
                $state['overdue'] === true
            ) {
                DB::table('service_sla_alerts')
                    ->insertOrIgnore($key + [
                        'code' => $this->code($model),
                        'target_seconds' =>
                            $state['target_seconds'],
                        'actual_seconds' =>
                            $state['actual_seconds'],
                        'detected_at' => now(),
                    ]);

                DB::table('service_sla_alerts')
                    ->where($key)
                    ->update([
                        'actual_seconds' =>
                            $state['actual_seconds'],
                        'resolved_at' => null,
                    ]);
            } else {
                DB::table('service_sla_alerts')
                    ->where($key)
                    ->whereNull('resolved_at')
                    ->update([
                        'resolved_at' => now(),

                        ...(
                            $state['actual_seconds'] !== null
                                ? [
                                    'actual_seconds' =>
                                        $state['actual_seconds'],
                                ]
                                : []
                        ),
                    ]);
            }
        }
    }

    public function sync(?User $actor = null): void
    {
        foreach (self::SERVICES as $service => [$class]) {
            if (
                $actor &&
                !$this->can($actor, $service)
            ) {
                continue;
            }

            $query = $class::query()
                ->whereNotNull('sla_policy_snapshot');

            $query->with(match ($service) {
                'merchandise' =>
                    ['user', 'revisionHistories'],

                'humas' =>
                    ['user', 'resultRevisions'],

                'schedule_request' =>
                    ['requester'],

                default =>
                    ['user'],
            });

            if ($class === BorrowRequest::class) {
                $query->where(
                    'request_type',
                    $service === 'asset_request'
                        ? 'asset_request'
                        : 'borrow'
                );
            }

            $query->where(function ($q) use ($service) {
                $q->whereIn(
                    'status',
                    ['pending', 'approved', 'processing']
                )->orWhereIn(
                    'id',
                    DB::table('service_sla_alerts')
                        ->where('service', $service)
                        ->whereNull('resolved_at')
                        ->select('ticket_id')
                );

                if ($service === 'humas') {
                    $q->orWhereHas('pendingResultRevisions');
                }
            });

            $query->chunkById(
                100,
                function ($models) use ($service) {
                    foreach ($models as $model) {
                        $this->refreshTicket($model);
                    }
                }
            );

            DB::table('service_sla_alerts')
                ->where('service', $service)
                ->whereNull('resolved_at')
                ->whereNotIn(
                    'ticket_id',
                    $class::query()->select('id')
                )
                ->update(['resolved_at' => now()]);
        }
    }
}