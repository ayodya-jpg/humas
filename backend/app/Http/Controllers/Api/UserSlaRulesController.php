<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class UserSlaRulesController extends Controller
{
    public function index(Request $request)
    {
        abort_unless($request->user(), 401);

        $policies = Schema::hasTable('service_sla_policies')
            ? DB::table('service_sla_policies')
                ->get(['service', 'approval_seconds', 'service_seconds'])
                ->keyBy('service')
            : collect();

        $labels = [
            'merchandise' => 'Merchandise',
            'humas' => 'Layanan HUMAS',
            'borrowing' => 'Peminjaman SEKPiM',
            'asset_request' => 'Request Kop, Amplop & Map',
            'schedule_request' => 'Pengajuan Jadwal Direktorat',
        ];

        $rules = [];

        foreach ($labels as $key => $label) {
            $policy = $policies->get($key);

            $rules[] = [
                'service' => $key,
                'label' => $label,

                'approval_seconds' => $policy?->approval_seconds === null
                    ? null
                    : (int) $policy->approval_seconds,

                'service_seconds' =>
                    $key === 'schedule_request' ||
                    $policy?->service_seconds === null
                        ? null
                        : (int) $policy->service_seconds,

                'service_applicable' => $key !== 'schedule_request',

                'service_rule' => match ($key) {
                    'humas' =>
                        'Sejak petugas mulai memproses hingga hasil pekerjaan selesai.',

                    'borrowing' =>
                        'Pukul 08.00 WIB tanggal pengambilan hingga bukti serah terima disimpan.',

                    'schedule_request' =>
                        'Hanya SLA Approval.',

                    default =>
                        'Pukul 08.00 WIB tanggal pengambilan hingga bukti penyerahan disimpan dan selesai.',
                },
            ];
        }

        return response()->json([
            'data' => ['services' => $rules],
        ])->header('Cache-Control', 'private, no-store');
    }
}
