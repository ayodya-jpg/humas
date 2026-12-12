<?php

namespace App\Observers;

use App\Models\Order;
use App\Models\BorrowRequest;
use App\Models\HumasServiceRequest;
use App\Models\EventScheduleRequest;
use App\Models\User;
use App\Services\SystemActionLog;
use Illuminate\Database\Eloquent\Model;

class ServiceActionObserver
{
    public function creating(Model $model): void
    {
        $targets = app(\App\Services\ServiceSlaTargets::class);
        $service = $targets->service($model);
        $field = \App\Services\ServiceSlaTargets::SERVICES[$service][2];

        $model->setAttribute(
            $field,
            app(\App\Services\AnnualServiceTicket::class)->issue($service)
        );

        $model->setAttribute(
            'sla_policy_snapshot',
            json_encode($targets->snapshot($service), JSON_THROW_ON_ERROR)
        );
    }

    public function updating(Model $model): void
    {
        $targets = app(\App\Services\ServiceSlaTargets::class);

        $field = \App\Services\ServiceSlaTargets::SERVICES[
            $targets->service($model)
        ][2];

        if (
            $model->isDirty($field) ||
            $model->isDirty('sla_policy_snapshot')
        ) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'ticket' => 'Nomor tiket dan target SLA historis tidak dapat diubah.',
            ]);
        }
    }

    private function service(Model $model): ?string
    {
        return match (true) {

            $model instanceof Order
                => 'merchandise',

            $model instanceof HumasServiceRequest
                => 'humas',

            $model instanceof BorrowRequest
                => $model->request_type === 'asset_request'
                    ? 'asset_request'
                    : 'borrowing',

            $model instanceof EventScheduleRequest
                => 'directorate_schedule',

            default => null,

        };
    }

    private function code(Model $model): string
    {
        return match (true) {

            $model instanceof Order
                => $model->order_code ?: "MER-{$model->id}",

            $model instanceof HumasServiceRequest
                => $model->service_code ?: "HUM-{$model->id}",

            $model instanceof BorrowRequest
                => $model->borrow_code ?: "BRW-{$model->id}",

            $model instanceof EventScheduleRequest
                => $model->request_code ?: "JAD-{$model->id}",

            default => "#{$model->id}",

        };
    }

    private function record(
        Model $model,
        string $action
    ): void {

        if (app()->runningInConsole() || !request()->is('api/*')) {
            return;
        }

        $actor = request()->user();

        $service = $this->service($model);

        if (!$actor instanceof User || !$service) {
            return;
        }

        SystemActionLog::record(

            actor: $actor,

            service: $service,

            action: $action,

            targetId: (string) $model->getKey(),

            targetCode: $this->code($model),

        );
    }

    public function created(Model $model): void
    {
        $this->record(
            $model,
            'submitted'
        );
    }

    public function updated(Model $model): void
    {
        /*
         * Catat perubahan status aktual.
         */

        if ($model->wasChanged('status')) {

            $status = $model->status;

            $previousStatus = $model->getOriginal('status');

            $action = match ($status) {

                'approved' => 'approved',

                'rejected' => 'rejected',

                'revision' => 'revision_requested',

                'processing' => 'work_started',

                'borrowed' => 'handed_over',

                'returned' => 'returned',

                'completed' => 'completed',

                'pending' => $previousStatus === 'revision'
                    ? 'resubmitted'
                    : 'submitted',

                default => null,

            };

            if ($action) {

                $this->record(
                    $model,
                    $action
                );

            }

            return;
        }

        /*
         * Status HUMAS Sedang Diproses menggunakan
         * work_started_at tanpa mengganti status approved.
         */

        if (

            $model instanceof HumasServiceRequest &&

            $model->wasChanged('work_started_at') &&

            $model->work_started_at !== null

        ) {

            $this->record(
                $model,
                'work_started'
            );

            return;
        }

        /*
         * Perubahan agenda Direktorat.
         */

        if (

            $model instanceof EventScheduleRequest &&

            $model->wasChanged([

                'title',

                'description',

                'directorate',

                'event_date',

                'start_time',

                'end_time',

                'all_day',

                'location',

                'requester_unit',

                'unit_id',

                'rundown_path',

                'tor_path',

                'edited_at',

            ])

        ) {

            $this->record(
                $model,
                'updated'
            );
        }
    }
}