<?php

namespace App\Services;

use DateTimeImmutable;
use DateTimeInterface;
use DateTimeZone;
use Throwable;

class DashboardSlaReportService
{
    private const SERVICES = [
        'merchandise' => 'Merchandise',
        'humas' => 'Layanan HUMAS',
        'borrowing' => 'Peminjaman SEKPiM',
        'asset_request' => 'Request Kop, Amplop & Map',
        'schedule_request' => 'Jadwal Direktorat',
    ];

    private const METRICS = [
        'decision' => 'Respons Keputusan',
        'approval' => 'Approval',
        'start' => 'Mulai Layanan',
        'waiting' => 'Tunggu Setelah Approval',
        'after_approval' => 'Durasi Layanan Setelah Approval',
        'processing' => 'Pengerjaan atau Masa Peminjaman',
        'completion' => 'Penyelesaian',
    ];

    private function parseDate(mixed $value): ?DateTimeImmutable
    {
        if (!$value || $value === '-') {
            return null;
        }

        try {
            if ($value instanceof DateTimeInterface) {
                return DateTimeImmutable::createFromInterface(
                    $value
                );
            }

            return new DateTimeImmutable(
                (string) $value,
                new DateTimeZone('UTC')
            );
        } catch (Throwable) {
            return null;
        }
    }

    private function formatDate(
        ?DateTimeImmutable $date
    ): string {
        return $date
            ?->setTimezone(
                new DateTimeZone('Asia/Jakarta')
            )
            ->format('d-m-Y H:i:s') ?? '';
    }

    private function duration(
        ?DateTimeImmutable $start,
        ?DateTimeImmutable $end
    ): ?int {

        if (!$start || !$end) {
            return null;
        }

        $seconds =
            $end->getTimestamp() -
            $start->getTimestamp();

        if ($seconds < 0) {
            return null;
        }

        return intdiv($seconds, 60);
    }

    private function formatDuration(
        ?int $minutes
    ): string {

        if ($minutes === null) {
            return '';
        }

        $days = intdiv($minutes, 1440);

        $hours = intdiv(
            $minutes % 1440,
            60
        );

        $remaining = $minutes % 60;

        return sprintf(
            '%d hari %d jam %d menit',
            $days,
            $hours,
            $remaining
        );
    }

    /*
    |--------------------------------------------------------------------------
    | HITUNG DURASI SETIAP PENGAJUAN
    |--------------------------------------------------------------------------
    */

    private function calculate(array $item): array
    {
        $service = $item['service'] ?? '';

        $status = $item['status'] ?? '';

        $submitted = $this->parseDate(
            $item['submitted_at'] ?? null
        );

        $initial = $this->parseDate(
            $item['initial_submitted_at'] ?? null
        );

        $resubmitted = $this->parseDate(
            $item['resubmitted_at'] ?? null
        );

        $notes = [];

        /*
         * Jangan menggunakan tanggal pengajuan ulang
         * sebagai tanggal pengajuan pertama.
         */

        if (!$initial) {

            if (
                $service === 'merchandise' &&
                $resubmitted
            ) {

                $notes[] =
                    'Waktu pengajuan pertama tidak tersedia.';

            } else {

                $initial = $submitted;

            }
        }

        $approved = $this->parseDate(
            $item['approved_at'] ?? null
        );

        $rejected = $this->parseDate(
            $item['rejected_at'] ?? null
        );

        $revision = $this->parseDate(
            $item['revision_requested_at'] ?? null
        );

        $started = $service === 'humas'
            ? $this->parseDate(
                $item['work_started_at'] ?? null
            )
            : null;

        $finished = $this->parseDate(
            $item['completed_at'] ?? null
        );

        /*
         * Hanya keputusan akhir yang tercatat.
         */

        $decision = null;

        $decisionLabel = '';

        if ($status === 'rejected') {

            $decision = $rejected;

            $decisionLabel = 'Ditolak';

            $approved = null;

        } elseif (in_array($status, [
            'approved',
            'borrowed',
            'returned',
            'completed',
        ], true)) {

            $decision = $approved;

            $decisionLabel = 'Disetujui';

        } else {

            $approved = null;

        }

        /*
         * Peminjaman:
         * waktu serah terima merupakan awal layanan.
         * Waktu pengembalian merupakan akhir layanan.
         */

        if ($service === 'borrowing') {

            $started = $this->parseDate(
                $item['borrowed_at'] ?? null
            );

            $finished = $this->parseDate(
                $item['returned_at'] ?? null
            );

            $notes[] =
                'Awal layanan berdasarkan serah terima barang.';

        }

        /*
         * Jadwal Direktorat:
         * approval mengakhiri proses pengajuan jadwal,
         * bukan membuktikan kegiatan sudah terlaksana.
         */

        if ($service === 'schedule_request') {

            $started = null;
            $finished = null;

            $notes[] =
                'Proses pengajuan jadwal berakhir pada keputusan.';

        }

        if (!in_array($status, [
            'returned',
            'completed',
        ], true)) {

            $finished = null;

        }

        if (in_array($status, [
            'pending',
            'revision',
            'rejected',
        ], true)) {

            $started = null;

        }

        if (
            !$started &&
            in_array($service, ['humas', 'borrowing'], true)
        ) {

            $notes[] =
                'Waktu mulai layanan belum tercatat.';

        }

        $pairs = [
            'decision' => [$initial, $decision],
            'approval' => [$initial, $approved],
            'start' => [$initial, $started],
            'waiting' => [$approved, $started],
            'after_approval' => [$approved, $finished],

            'processing' => [$started, $finished],
            'completion' => [$initial, $finished],
        ];

        $metrics = [];

        foreach ($pairs as $key => [$from, $to]) {

            $metrics[$key] =
                $this->duration($from, $to);

            if (
                $from &&
                $to &&
                $to < $from
            ) {

                $notes[] =
                    'Urutan waktu tidak valid: ' .
                    self::METRICS[$key] . '.';

            }
        }

        return [
            'initial' => $initial,
            'submitted' => $submitted,
            'revision' => $revision,
            'resubmitted' => $resubmitted,
            'decision' => $decision,
            'decision_label' => $decisionLabel,
            'approved' => $approved,
            'started' => $started,
            'finished' => $finished,
            'metrics' => $metrics,
            'notes' => implode(' ', array_unique($notes)),
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | BENTUK DATA WORKSHEET
    |--------------------------------------------------------------------------
    */

    public function build(iterable $requests): array
    {
        $detailHeaders = [
            'No',
            'Kode Pengajuan',
            'Layanan',
            'Unit / Program Studi',
            'Pemohon',
            'Status',
            'Pengajuan Pertama (WIB)',
            'Pengajuan Terakhir (WIB)',
            'Permintaan Revisi (WIB)',
            'Pengajuan Ulang (WIB)',
            'Keputusan',
            'Waktu Keputusan (WIB)',
            'Waktu Approval (WIB)',
            'Mulai Layanan (WIB)',
            'Selesai (WIB)',
        ];

        foreach (self::METRICS as $label) {

            $detailHeaders[] = $label;

            $detailHeaders[] =
                $label . ' (Menit)';

        }

        $detailHeaders[] = 'Catatan';

        $detailRows = [];

        $groups = [];

        $number = 1;

        foreach ($requests as $item) {

            $service = $item['service'] ?? '';

            if (!isset(self::SERVICES[$service])) {
                continue;
            }

            $calculation = $this->calculate($item);

            $row = [
                $number++,
                $item['code'] ?? '',
                self::SERVICES[$service],
                $item['unit'] ?? '',
                $item['requester'] ?? '',
                $item['status'] ?? '',

                $this->formatDate(
                    $calculation['initial']
                ),

                $this->formatDate(
                    $calculation['submitted']
                ),

                $this->formatDate(
                    $calculation['revision']
                ),

                $this->formatDate(
                    $calculation['resubmitted']
                ),

                $calculation['decision_label'],

                $this->formatDate(
                    $calculation['decision']
                ),

                $this->formatDate(
                    $calculation['approved']
                ),

                $this->formatDate(
                    $calculation['started']
                ),

                $this->formatDate(
                    $calculation['finished']
                ),
            ];

            if (!isset($groups[$service])) {

                $groups[$service] = [
                    'total' => 0,
                    'metrics' => [],
                ];

            }

            $groups[$service]['total']++;

            foreach (self::METRICS as $key => $label) {

                $value = $calculation['metrics'][$key];

                $row[] = $this->formatDuration($value);

                $row[] = $value;

                if ($value !== null) {

                    $groups[$service]['metrics'][$key][] =
                        $value;

                }
            }

            $row[] = $calculation['notes'];

            $detailRows[] = $row;
        }

        /*
         * Rata-rata hanya berdasarkan durasi yang valid.
         * Data kosong tidak dianggap nol.
         */

        $summaryHeaders = [
            'Layanan',
            'Total Pengajuan',
        ];

        foreach (self::METRICS as $label) {

            $summaryHeaders[] =
                'Data Valid ' . $label;

            $summaryHeaders[] =
                'Rata-rata ' . $label;

            $summaryHeaders[] =
                'Rata-rata ' . $label . ' (Menit)';

        }

        $summaryRows = [];

        foreach (self::SERVICES as $key => $label) {

            if (!isset($groups[$key])) {
                continue;
            }

            $group = $groups[$key];

            $row = [
                $label,
                $group['total'],
            ];

            foreach (self::METRICS as $metric => $name) {

                $values =
                    $group['metrics'][$metric] ?? [];

                $count = count($values);

                $average = $count > 0
                    ? array_sum($values) / $count
                    : null;

                $row[] = $count;

                $row[] = $this->formatDuration(
                    $average !== null
                        ? (int) round($average)
                        : null
                );

                $row[] = $average !== null
                    ? round($average, 2)
                    : null;
            }

            $summaryRows[] = $row;
        }

        return [
            [
                'name' => 'SLA Detail',
                'headers' => $detailHeaders,
                'rows' => $detailRows,
            ],
            [
                'name' => 'SLA Ringkasan',
                'headers' => $summaryHeaders,
                'rows' => $summaryRows,
            ],
        ];
    }
}
