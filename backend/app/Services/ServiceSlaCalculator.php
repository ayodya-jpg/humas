<?php

namespace App\Services;

use DateTimeImmutable;
use DateTimeInterface;
use DateTimeZone;
use Throwable;

class ServiceSlaCalculator
{
    private const WORK_START = '08:00:00';

    private const WORK_END = '16:00:00';

    private DateTimeZone $timezone;

    private DateTimeZone $storageTimezone;

    private array $holidays;

    public function __construct(
        array $holidays = [],
        string $storageTimezone = 'UTC'
    ) {
        $this->timezone =
            new DateTimeZone('Asia/Jakarta');

        $this->storageTimezone =
            new DateTimeZone($storageTimezone);

        $this->holidays =
            array_fill_keys($holidays, true);
    }

    /*
    |--------------------------------------------------------------------------
    | PARSE TIMESTAMP
    |--------------------------------------------------------------------------
    */

    public function parse(
        mixed $value
    ): ?DateTimeImmutable {

        if (
            $value === null ||
            $value === '' ||
            $value === '-'
        ) {
            return null;
        }

        try {

            if ($value instanceof DateTimeInterface) {

                return DateTimeImmutable::createFromInterface(
                    $value
                )->setTimezone($this->timezone);

            }

            $value = trim((string) $value);

            /*
             * Timestamp harus memiliki tanggal dan waktu.
             * Tanggal tanpa jam tidak dianggap timestamp.
             */

            if (!preg_match(
                '/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/',
                $value
            )) {
                return null;
            }

            $date = new DateTimeImmutable(
                $value,
                $this->storageTimezone
            );

            $errors = DateTimeImmutable::getLastErrors();

            if (
                $errors !== false &&
                (
                    $errors['warning_count'] > 0 ||
                    $errors['error_count'] > 0
                )
            ) {
                return null;
            }

            return $date->setTimezone(
                $this->timezone
            );

        } catch (Throwable) {

            return null;

        }
    }

    /*
    |--------------------------------------------------------------------------
    | START OF SERVICE
    |--------------------------------------------------------------------------
    |
    | Tanggal pengambilan merupakan tanggal lokal WIB.
    | Tidak dikonversi dari tengah malam UTC.
    |
    */

    public function scheduledStart(
        mixed $value
    ): ?DateTimeImmutable {

        if (!$value) {
            return null;
        }

        $date = $value instanceof DateTimeInterface
            ? $value->format('Y-m-d')
            : substr(trim((string) $value), 0, 10);

        if (!preg_match(
            '/^\d{4}-\d{2}-\d{2}$/',
            $date
        )) {
            return null;
        }

        try {

            $result = new DateTimeImmutable(
                $date . ' ' . self::WORK_START,
                $this->timezone
            );

            if (
                $result->format('Y-m-d') !== $date
            ) {
                return null;
            }

            return $result;

        } catch (Throwable) {

            return null;

        }
    }

    /*
    |--------------------------------------------------------------------------
    | WORKING DAYS
    |--------------------------------------------------------------------------
    */

    public function isWorkingDay(
        DateTimeImmutable $date
    ): bool {

        $date = $date->setTimezone(
            $this->timezone
        );

        $day = (int) $date->format('N');

        return
            $day >= 1 &&
            $day <= 5 &&
            !isset(
                $this->holidays[
                    $date->format('Y-m-d')
                ]
            );
    }

    /*
    |--------------------------------------------------------------------------
    | WORKING TIME
    |--------------------------------------------------------------------------
    |
    | Menghitung durasi efektif Senin-Jumat.
    | Jam kerja 08.00 - 16.00 WIB.
    |
    | Tidak menghasilkan durasi negatif.
    | Timestamp tidak lengkap menghasilkan null.
    |
    */

    public function workingSeconds(
        ?DateTimeImmutable $start,
        ?DateTimeImmutable $end
    ): ?int {

        if (!$start || !$end) {
            return null;
        }

        $start = $start->setTimezone(
            $this->timezone
        );

        $end = $end->setTimezone(
            $this->timezone
        );

        if ($end < $start) {
            return null;
        }

        if ($start == $end) {
            return 0;
        }

        $seconds = 0;

        $cursor = $start->setTime(
            0,
            0,
            0
        );

        while ($cursor < $end) {

            if ($this->isWorkingDay($cursor)) {

                $workStart =
                    $cursor->setTime(8, 0, 0);

                $workEnd =
                    $cursor->setTime(16, 0, 0);

                $effectiveStart =
                    $start > $workStart
                        ? $start
                        : $workStart;

                $effectiveEnd =
                    $end < $workEnd
                        ? $end
                        : $workEnd;

                if (
                    $effectiveEnd >
                    $effectiveStart
                ) {

                    $seconds +=
                        $effectiveEnd->getTimestamp() -
                        $effectiveStart->getTimestamp();

                }
            }

            $cursor =
                $cursor->modify('+1 day');
        }

        return $seconds;
    }

    public function workingMinutes(
        ?DateTimeImmutable $start,
        ?DateTimeImmutable $end
    ): ?int {

        $seconds =
            $this->workingSeconds($start, $end);

        return $seconds === null
            ? null
            : intdiv($seconds, 60);
    }

    /*
    |--------------------------------------------------------------------------
    | DURATION FORMAT
    |--------------------------------------------------------------------------
    */

    public function formatDuration(
        ?int $seconds
    ): string {

        if ($seconds === null || $seconds < 0) {

            return '-';

        }

        if ($seconds === 0) {

            return '0 menit';

        }

        $days = intdiv($seconds, 28800);
        $hours = intdiv(
            $seconds % 28800,
            3600
        );

        $minutes = intdiv(
            $seconds % 3600,
            60
        );

        $remaining =
            $seconds % 60;

        $parts = $days ? [$days . ' hari kerja'] : [];

        if ($hours > 0) {

            $parts[] =
                $hours . ' jam';

        }

        if ($minutes > 0) {

            $parts[] =
                $minutes . ' menit';

        }

        if ($remaining > 0) {

            $parts[] =
                $remaining . ' detik';

        }

        return implode(' ', $parts);
    }

    public function formatTimestamp(
        ?DateTimeImmutable $date
    ): ?string {

        return $date
            ?->setTimezone($this->timezone)
            ->format('Y-m-d H:i:s');
    }

    /*
    |--------------------------------------------------------------------------
    | CALCULATE SLA
    |--------------------------------------------------------------------------
    |
    | Format input menggunakan atribut transaksi.
    |
    | merchandise
    | borrowing
    | asset_request
    | humas
    | schedule_request
    |
    */

    public function calculate(
        string $service,
        array $item
    ): array {

        $supported = [
            'merchandise',
            'borrowing',
            'asset_request',
            'humas',
            'schedule_request',
        ];

        if (!in_array(
            $service,
            $supported,
            true
        )) {

            throw new \InvalidArgumentException(
                'Jenis layanan SLA tidak dikenal.'
            );

        }

        $status = $item['status'] ?? '';

        $notes = [];

        /*
        |--------------------------------------------------------------------------
        | SUBMISSION TIMESTAMPS
        |--------------------------------------------------------------------------
        */

        $initial = $this->parse(
            $item['initial_submitted_at']
                ?? $item['created_at']
                ?? null
        );

        $submitted = $this->parse(
            $item['submitted_at']
                ?? $item['created_at']
                ?? null
        );

        $revision = $this->parse(
            $item['revision_requested_at']
                ?? null
        );

        $resubmitted = $this->parse(
            $item['resubmitted_at']
                ?? null
        );

        $latestSubmission = $submitted;

        if (
            $resubmitted &&
            (
                !$latestSubmission ||
                $resubmitted > $latestSubmission
            )
        ) {

            $latestSubmission = $resubmitted;

        }

        /*
         * Apabila terdapat revisi tetapi pengajuan ulang
         * terakhir belum dapat dibuktikan, jangan
         * menggunakan timestamp pengajuan lama.
         */

        if (
            $revision &&
            (
                !$resubmitted ||
                $resubmitted < $revision
            )
        ) {

            $latestSubmission = null;

            $notes[] =
                'Timestamp pengajuan ulang terakhir belum tersedia.';

        }

        /*
        |--------------------------------------------------------------------------
        | APPROVAL
        |--------------------------------------------------------------------------
        */

        $approved = null;

        $approvedStatuses = [
            'approved',
            'borrowed',
            'returned',
            'completed',
        ];

        if (in_array(
            $status,
            $approvedStatuses,
            true
        )) {

            $approved = $this->parse(
                $service === 'schedule_request'
                    ? (
                        $item['reviewed_at']
                            ?? $item['approved_at']
                            ?? null
                    )
                    : (
                        $item['approved_at']
                            ?? null
                    )
            );
        }

        $approvalSeconds =
            $this->workingSeconds(
                $latestSubmission,
                $approved
            );

        if (
            in_array(
                $status,
                $approvedStatuses,
                true
            ) &&
            $approvalSeconds === null
        ) {

            $notes[] =
                'Timestamp SLA Approval belum lengkap atau tidak valid.';

        }

        /*
        |--------------------------------------------------------------------------
        | SERVICE START AND FINISH
        |--------------------------------------------------------------------------
        */

        $started = null;

        $finished = null;

        $scheduled = null;

        $waitingSeconds = null;

        /*
         * Merchandise:
         *
         * Lampiran pengajuan bukan bukti penyerahan.
         * Gunakan bukti penyerahan khusus dari admin.
         */

        if ($service === 'merchandise') {

            $scheduled =
                $item['pickup_date'] ?? null;

            if ($approved) {

                $started =
                    $this->scheduledStart(
                        $scheduled
                    );

            }

            if (
                $status === 'completed' &&
                !empty($item['handover_evidence_path'])
            ) {

                $finished = $this->parse(
                    $item['completed_at'] ?? null
                );

            } elseif (
                $status === 'completed'
            ) {

                $notes[] =
                    'Bukti penyerahan merchandise belum tersedia.';

            }
        }

        /*
         * Peminjaman:
         *
         * SLA berhenti pada serah terima.
         * Pengembalian tidak menjadi akhir SLA.
         */

        if ($service === 'borrowing') {

            $scheduled =
                $item['borrow_date'] ?? null;

            if ($approved) {

                $started =
                    $this->scheduledStart(
                        $scheduled
                    );

            }

            if (
                in_array(
                    $status,
                    [
                        'borrowed',
                        'returned',
                        'completed',
                    ],
                    true
                ) &&
                !empty($item['handover_evidence_path'])
            ) {

                $finished =
                    $this->parse(
                        $item['borrowed_at'] ?? null
                    );

            }
        }

        /*
         * Request Kop, Amplop & Map habis pakai.
         */

        if ($service === 'asset_request') {

            $scheduled =
                $item['borrow_date'] ?? null;

            if ($approved) {

                $started =
                    $this->scheduledStart(
                        $scheduled
                    );

            }

            if (
                $status === 'completed' &&
                !empty($item['handover_evidence_path'])
            ) {

                $finished =
                    $this->parse(
                        $item['completed_at'] ?? null
                    );

            }
        }

        /*
         * HUMAS:
         *
         * Waktu mulai wajib berasal dari tombol
         * Mulai Proses Layanan.
         */

        if ($service === 'humas') {

            $scheduled =
                $item['event_date'] ?? null;

            if ($approved) {

                $started = $this->parse(
                    $item['work_started_at'] ?? null
                );

            }

            if (
                $started &&
                $approved &&
                $started < $approved
            ) {

                $started = null;

                $notes[] =
                    'Waktu pengerjaan mendahului approval.';

            }

            if (
                $status === 'completed' &&
                (
                    !empty($item['result_link']) ||
                    !empty($item['result_file_path'])
                )
            ) {

                $finished = $this->parse(
                    $item['completed_at'] ?? null
                );

            }

            $waitingSeconds =
                $this->workingSeconds(
                    $approved,
                    $started
                );
        }

        /*
         * Jadwal Direktorat:
         *
         * Hanya SLA Approval.
         * Tidak membuat duplikasi SLA Pelayanan.
         */

        if ($service === 'schedule_request') {

            $scheduled =
                $item['event_date'] ?? null;

            $started = null;

            $finished = null;

        }

        /*
        |--------------------------------------------------------------------------
        | SLA VALIDATION
        |--------------------------------------------------------------------------
        */

        if (
            $finished &&
            $approved &&
            $finished < $approved
        ) {

            $finished = null;

            $notes[] =
                'Timestamp penyelesaian mendahului approval.';

        }

        if (
            $started &&
            $approved &&
            $service !== 'humas' &&
            $approved > $started
        ) {

            $notes[] =
                'Approval dilakukan setelah awal jadwal pelayanan.';

        }

        $serviceSeconds = null;

        if ($service !== 'schedule_request') {

            $serviceSeconds =
                $this->workingSeconds(
                    $started,
                    $finished
                );

            if (
                $finished &&
                $serviceSeconds === null
            ) {

                $notes[] =
                    'Timestamp awal atau akhir pelayanan belum valid.';

            }

            if (
                $status === 'completed' &&
                $serviceSeconds === null
            ) {

                $notes[] =
                    'SLA Pelayanan tidak dapat dihitung dari data historis.';

            }
        }

        /*
        |--------------------------------------------------------------------------
        | OUTPUT
        |--------------------------------------------------------------------------
        */

        return [

            'service' => $service,

            'status' => $status,

            'initial_submitted_at' =>
                $this->formatTimestamp($initial),

            'revision_requested_at' =>
                $this->formatTimestamp($revision),

            'latest_submitted_at' =>
                $this->formatTimestamp($latestSubmission),

            'approved_at' =>
                $this->formatTimestamp($approved),

            'scheduled_date' => $scheduled,

            'service_started_at' =>
                $this->formatTimestamp($started),

            'service_finished_at' =>
                $this->formatTimestamp($finished),

            'approval_seconds' =>
                $approvalSeconds,

            'service_seconds' =>
                $serviceSeconds,

            'waiting_seconds' =>
                $waitingSeconds,

            'approval_duration' =>
                $this->formatDuration(
                    $approvalSeconds
                ),

            'service_duration' =>
                $service === 'schedule_request'
                    ? null
                    : $this->formatDuration(
                        $serviceSeconds
                    ),

            'waiting_duration' =>
                $service === 'humas'
                    ? $this->formatDuration(
                        $waitingSeconds
                    )
                    : null,

            'notes' =>
                array_values(
                    array_unique($notes)
                ),
        ];
    }
}