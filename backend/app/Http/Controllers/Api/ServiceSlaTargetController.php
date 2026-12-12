<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ServiceSlaTargets;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ServiceSlaTargetController extends Controller
{
    public function index(Request $request)
    {
        abort_if(
            app(\App\Services\ServiceReportAccess::class)->personal($request->user()),
            403
        );
        abort_unless(
            $request->user()->hasPermission('sla.settings.manage'),
            403
        );

        return response()->json([
            'data' => DB::table('service_sla_policies')
                ->get()
                ->map(fn ($policy) => [
                    'service' => $policy->service,

                    'label' => ServiceSlaTargets::SERVICES[
                        $policy->service
                    ][1],

                    'approval_days' =>
                        $policy->approval_seconds === null
                            ? null
                            : $policy->approval_seconds / 28800,

                    'service_days' =>
                        $policy->service_seconds === null
                            ? null
                            : $policy->service_seconds / 28800,

                    'version' => $policy->version,
                ]),
        ]);
    }

    public function update(Request $request)
    {
        abort_if(
            app(\App\Services\ServiceReportAccess::class)->personal($request->user()),
            403
        );
        abort_unless(
            $request->user()->hasPermission('sla.settings.manage'),
            403
        );

        $data = $request->validate([
            'policies' => ['required', 'array', 'size:5'],

            'policies.*.service' => [
                'required',
                'distinct',
                Rule::in(array_keys(ServiceSlaTargets::SERVICES)),
            ],

            'policies.*.version' => [
                'required', 'integer', 'min:1',
            ],

            'policies.*.approval_days' => [
                'nullable', 'numeric', 'min:0', 'max:3650',
            ],

            'policies.*.service_days' => [
                'nullable', 'numeric', 'min:0', 'max:3650',
            ],
        ]);

        DB::transaction(function () use ($data, $request) {
            $policies = $data['policies'];

            usort(
                $policies,
                fn ($a, $b) => strcmp($a['service'], $b['service'])
            );

            foreach ($policies as $policy) {
                $row = DB::table('service_sla_policies')
                    ->where('service', $policy['service'])
                    ->lockForUpdate()
                    ->first();

                abort_unless(
                    $row &&
                    (int) $row->version === (int) $policy['version'],
                    409,
                    'Pengaturan berubah. Muat ulang sebelum menyimpan.'
                );

                $seconds = fn ($key) =>
                    !isset($policy[$key]) || $policy[$key] === ''
                        ? null
                        : (int) round((float) $policy[$key] * 28800);

                DB::table('service_sla_policies')
                    ->where('service', $policy['service'])
                    ->update([
                        'approval_seconds' =>
                            $seconds('approval_days'),

                        'service_seconds' =>
                            $policy['service'] === 'schedule_request'
                                ? null
                                : $seconds('service_days'),

                        'version' => (int) $row->version + 1,
                        'updated_by' => $request->user()->id,
                        'updated_at' => now(),
                    ]);
            }
        });

        return response()->json([
            'success' => true,
            'message' =>
                'Target SLA disimpan. Berlaku untuk tiket baru.',
        ]);
    }

    public function notifications(
        Request $request,
        ServiceSlaTargets $targets
    ) {
        $services = array_values(array_filter(
            array_keys(ServiceSlaTargets::SERVICES),
            fn ($key) => $targets->can($request->user(), $key)
        ));

        if (!$services) {
            return response()->json(['data' => []]);
        }

        $targets->sync($request->user());
        $calculator = $targets->calculator();

        return response()->json([
            'data' => DB::table('service_sla_alerts')
                ->whereIn('service', $services)
                ->orderByRaw('resolved_at IS NULL DESC')
                ->orderByDesc('id')
                ->limit(200)
                ->get()
                ->map(function ($alert) use ($targets, $calculator) {
                    $stage = $alert->stage === 'approval'
                        ? 'Approval'
                        : 'Pelayanan';

                    $active = $alert->resolved_at === null;

                    $excess = max(
                        0,
                        (int) $alert->actual_seconds -
                        (int) $alert->target_seconds
                    );

                    return [
                        'id' => 'sla:' . $alert->id,

                        'path' => $targets->path(
                            $alert->service,
                            (int) $alert->ticket_id
                        ),

                        'title' => $active
                            ? 'Melebihi SLA ' . $stage
                            : 'Riwayat keterlambatan SLA ' . $stage,

                        'description' =>
                            ServiceSlaTargets::SERVICES[
                                $alert->service
                            ][1] .
                            ' ' . $alert->code .
                            ' melebihi target selama ' .
                            $calculator->formatDuration($excess) .
                            (
                                $active
                                    ? '. Mohon segera ditindaklanjuti.'
                                    : '. Tahap ini sudah ditindaklanjuti.'
                            ),

                        'meta' =>
                            'Target: ' .
                            $calculator->formatDuration(
                                (int) $alert->target_seconds
                            ),

                        'color' => $active ? 'danger' : 'secondary',
                        'icon' => 'bi-alarm',
                        'persistent' => $active,
                        'reminderPriority' => $active ? 100 : 0,
                        'sortDate' => $alert->detected_at,
                    ];
                }),
        ]);
    }
}