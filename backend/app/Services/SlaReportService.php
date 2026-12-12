<?php

namespace App\Services;

use App\Models\User;
use App\Models\Order;
use App\Models\BorrowRequest;
use App\Models\HumasServiceRequest;
use App\Models\EventScheduleRequest;
use DateTimeImmutable;
use DateTimeZone;
use InvalidArgumentException;

class SlaReportService
{
    private ServiceSlaCalculator $calculator;

    private DateTimeZone $timezone;

    private DateTimeZone $storageTimezone;

    private const LABELS = [
        'merchandise' => 'Merchandise',
        'humas' => 'Layanan HUMAS',
        'borrowing' => 'Peminjaman SEKPiM',
        'asset_request' => 'Request Kop, Amplop & Map',
        'schedule_request' => 'Jadwal Direktorat',
    ];

    public function __construct()
    {
        $this->timezone =
            new DateTimeZone('Asia/Jakarta');

        $storageTimezone =
            config('app.timezone', 'UTC');

        $this->storageTimezone =
            new DateTimeZone($storageTimezone);

        $this->calculator =
            new ServiceSlaCalculator(
                config('sla.holidays', []),
                $storageTimezone
            );
    }

    /*
    |--------------------------------------------------------------------------
    | DATE RANGE
    |--------------------------------------------------------------------------
    */

    public function transactionData(\Illuminate\Database\Eloquent\Model $model): array
    {
        return match (true) {
            $model instanceof Order => $this->normalizeOrder($model),
            $model instanceof HumasServiceRequest => $this->normalizeHumas($model),
            $model instanceof BorrowRequest => $this->normalizeBorrow($model),
            $model instanceof EventScheduleRequest => $this->normalizeSchedule($model),
            default => throw new \InvalidArgumentException('Model SLA tidak dikenal.'),
        };
    }

    private function parseDay(
        string $value
    ): DateTimeImmutable {

        $date = DateTimeImmutable::createFromFormat(
            '!Y-m-d',
            $value,
            $this->timezone
        );

        if (
            !$date ||
            $date->format('Y-m-d') !== $value
        ) {
            throw new InvalidArgumentException(
                'Tanggal laporan tidak valid.'
            );
        }

        return $date;
    }

    private function bounds(
        string $from,
        string $to
    ): array {

        $start = $this->parseDay($from);
        $end = $this->parseDay($to);

        if ($end < $start) {
            throw new InvalidArgumentException(
                'Tanggal akhir mendahului tanggal awal.'
            );
        }

        return [
            $start,
            $end->modify('+1 day'),
        ];
    }

    private function inPeriod(
        mixed $value,
        DateTimeImmutable $start,
        DateTimeImmutable $end
    ): bool {

        $date = $this->calculator->parse($value);

        return
            $date !== null &&
            $date >= $start &&
            $date < $end;
    }

    /*
    |--------------------------------------------------------------------------
    | PERMISSION
    |--------------------------------------------------------------------------
    |
    | Scope SLA tidak memberikan akses otomatis
    | terhadap seluruh layanan.
    |
    */

    private function can(
        User $actor,
        string $permission
    ): bool {

        return
            $actor->role === 'superadmin' ||
            $actor->hasPermission($permission);
    }

    private function validateAccess(
        User $actor
    ): void {
        abort_if(
            app(\App\Services\ServiceReportAccess::class)->personal($actor),
            403,
            'Akun user hanya dapat melihat ketentuan SLA.'
        );

        abort_unless(
            $this->can($actor, 'dashboard.view') &&
            $this->can($actor, 'dashboard.sla.view'),
            403,
            'Anda tidak memiliki akses laporan SLA.'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | FILTER HELPERS
    |--------------------------------------------------------------------------
    */

    private function applyPeriod(
        $query,
        array $columns,
        DateTimeImmutable $start,
        DateTimeImmutable $end
    ): void {

        $from = $start
            ->setTimezone($this->storageTimezone)
            ->format('Y-m-d H:i:s');

        $until = $end
            ->setTimezone($this->storageTimezone)
            ->format('Y-m-d H:i:s');

        $query->where(
            function ($outer) use (
                $columns,
                $from,
                $until
            ) {

                foreach ($columns as $column) {

                    $outer->orWhere(
                        function ($inner) use (
                            $column,
                            $from,
                            $until
                        ) {

                            $inner
                                ->where(
                                    $column,
                                    '>=',
                                    $from
                                )
                                ->where(
                                    $column,
                                    '<',
                                    $until
                                );
                        }
                    );
                }
            }
        );
    }

    private function unitMatches(
        array $item,
        string $filter
    ): bool {

        if ($filter === 'all') {
            return true;
        }

        $unitId = $item['unit_id'] ?? null;

        if ($filter === 'unknown') {
            return empty($unitId);
        }

        return
            !empty($unitId) &&
            $filter === 'id:' . $unitId;
    }

    private function clean(
        mixed $value,
        string $fallback = '-'
    ): string {

        $value = trim((string) ($value ?? ''));

        return $value !== ''
            ? $value
            : $fallback;
    }

    private function coverageLabel(
        mixed $value
    ): string {

        $parts = preg_split(
            '/[;,]/',
            (string) $value
        ) ?: [];

        $labels = [];

        foreach ($parts as $part) {

            $part = trim($part);

            if ($part === '') {
                continue;
            }

            $labels[] = match (strtoupper($part)) {
                'REQUEST DESIGN INSTAGRAM' =>
                    'Request Design Instagram',

                'DOKUMENTASI' =>
                    'Dokumentasi',

                'PUBLIKASI WEBSITE' =>
                    'Publikasi Website',

                'PUBLIKASI MEDIA MASSA' =>
                    'Publikasi Media Massa',

                'YOUTUBE' =>
                    'YouTube',

                'VIDEO REELS' =>
                    'Video Reels',

                'SOCIAL MEDIA' =>
                    'Social Media (Data Lama)',

                default => $part,
            };
        }

        $labels = array_values(
            array_unique($labels)
        );

        sort($labels, SORT_NATURAL | SORT_FLAG_CASE);

        return $labels
            ? implode('; ', $labels)
            : 'Layanan HUMAS';
    }

    /*
    |--------------------------------------------------------------------------
    | TRANSACTION NORMALIZATION
    |--------------------------------------------------------------------------
    */

    private function normalizeOrder(
        Order $order
    ): array {

        $attributes = $order->getAttributes();

        $histories = $order->revisionHistories
            ->sortByDesc(
                fn ($history) =>
                    $history->requested_at?->getTimestamp() ?? 0
            )
            ->values();

        $latest = $histories->first();

        if ($latest) {

            $attributes['revision_requested_at'] =
                $latest->getRawOriginal('requested_at');

            $attributes['resubmitted_at'] =
                $latest->getRawOriginal('resubmitted_at');
        }

        $attributes['initial_submitted_at'] =
            $order->getRawOriginal('created_at');

        $attributes['service'] =
            'merchandise';

        $attributes['code'] =
            $order->order_code ?: 'MER-' . $order->id;

        $attributes['requester'] =
            $order->user?->name;

        $attributes['unit'] =
            $order->unit_name;

        $attributes['subservice'] =
            'Merchandise';

        $attributes['revision_count'] =
            $histories->count();

        /*
         * Simpan tanggal setiap revisi dan pengajuan ulang.
         * Satu tiket tetap menghasilkan satu baris laporan.
         */

        $attributes['revision_dates'] = $histories
            ->sortBy('requested_at')
            ->values()
            ->map(fn ($history) => [
                'requested_at' =>
                    $history->getRawOriginal('requested_at'),

                'resubmitted_at' =>
                    $history->getRawOriginal('resubmitted_at'),
            ])
            ->all();

        $attributes['revision_history'] =
            $histories
                ->sortBy('requested_at')
                ->map(function ($history) {

                    $requested = $this->stamp(
                        $history->getRawOriginal('requested_at')
                    );

                    $resubmitted = $this->stamp(
                        $history->getRawOriginal('resubmitted_at')
                    );

                    return
                        'Revisi: ' . ($requested ?: '-') .
                        '; Pengajuan ulang: ' .
                        ($resubmitted ?: '-');
                })
                ->implode(PHP_EOL);

        return $attributes;
    }

    private function normalizeHumas(
        HumasServiceRequest $item
    ): array {

        $report = HumasResultReport::data($item);

        return array_replace(
            $item->getAttributes(),
            [
                'completed_at' => $report['completed_at'],
                'result_revision_history' => $report['result_revision_history'],
                'service' => 'humas',

                'code' =>
                    $item->service_code ?: 'HMS-' . $item->id,

                'requester' =>
                    $item->applicant_name
                    ?: $item->user?->name,

                'unit' =>
                    $item->resolved_unit_name,

                'subservice' =>
                    $this->coverageLabel(
                        $item->coverage_type
                    ),

                'revision_count' => null,

                'revision_history' => null,
            ]
        );
    }

    private function normalizeBorrow(
        BorrowRequest $item
    ): array {

        $service =
            $item->request_type === 'asset_request'
                ? 'asset_request'
                : 'borrowing';

        return array_replace(
            $item->getAttributes(),
            [
                'service' => $service,

                'code' =>
                    $item->borrow_code ?: 'BRW-' . $item->id,

                'requester' =>
                    $item->user?->name,

                'unit' =>
                    $item->unit_name,

                'subservice' =>
                    self::LABELS[$service],

                'revision_count' => null,

                'revision_history' => null,
            ]
        );
    }

    private function normalizeSchedule(
        EventScheduleRequest $item
    ): array {

        return array_replace(
            $item->getAttributes(),
            [
                'service' =>
                    'schedule_request',

                'code' =>
                    $item->request_code ?: 'JDL-' . $item->id,

                'requester' =>
                    $item->requester?->name,

                'unit' =>
                    $item->requester_unit,

                'subservice' =>
                    'Pengajuan Jadwal Direktorat',

                'submitted_at' =>
                    $item->getRawOriginal('created_at'),

                'revision_count' => null,

                'revision_history' => null,
            ]
        );
    }

    /*
    |--------------------------------------------------------------------------
    | LOAD TRANSACTIONS
    |--------------------------------------------------------------------------
    */

    private function loadRows(
        User $actor,
        DateTimeImmutable $start,
        DateTimeImmutable $end,
        string $service
    ): iterable {

        /*
         * MERCHANDISE
         */

        if (
            in_array(
                $service,
                ['all', 'merchandise'],
                true
            ) &&
            $this->can(
                $actor,
                'approval.merchandise.view'
            )
        ) {

            $query = Order::query()->with([
                'user',
                'revisionHistories',
            ]);

            $this->applyPeriod(
                $query,
                ['approved_at', 'completed_at'],
                $start,
                $end
            );

            foreach (
                $query->lazyById(200) as $order
            ) {
                yield $this->normalizeOrder($order);
            }
        }

        /*
         * HUMAS
         */

        if (
            in_array(
                $service,
                ['all', 'humas'],
                true
            ) &&
            $this->can(
                $actor,
                'approval.humas.view'
            )
        ) {

            $query = HumasServiceRequest::query()
                ->with(['user', 'resultRevisions']);

            $query->where(function ($period) use ($start, $end) {
                $this->applyPeriod($period, ['approved_at', 'completed_at'], $start, $end);
                $period->orWhereHas('resultRevisions', function ($revisions) use ($start, $end) {
                    $revisions->where('resolved_at', '>=', $start->setTimezone($this->storageTimezone)->format('Y-m-d H:i:s'))
                        ->where('resolved_at', '<', $end->setTimezone($this->storageTimezone)->format('Y-m-d H:i:s'));
                });
            });

            foreach (
                $query->lazyById(200) as $item
            ) {
                yield $this->normalizeHumas($item);
            }
        }

        /*
         * BORROWING & ASSET REQUEST
         */

        if (
            in_array(
                $service,
                ['all', 'borrowing', 'asset_request'],
                true
            ) &&
            $this->can(
                $actor,
                'approval.borrowing.view'
            )
        ) {

            $query = BorrowRequest::query()
                ->with('user');

            $query->whereIn(
                'request_type',
                ['borrow', 'asset_request']
            );

            if ($service === 'borrowing') {
                $query->where(
                    'request_type',
                    'borrow'
                );
            }

            if ($service === 'asset_request') {
                $query->where(
                    'request_type',
                    'asset_request'
                );
            }

            $this->applyPeriod(
                $query,
                [
                    'approved_at',
                    'borrowed_at',
                    'completed_at',
                ],
                $start,
                $end
            );

            foreach (
                $query->lazyById(200) as $item
            ) {
                yield $this->normalizeBorrow($item);
            }
        }

        /*
         * DIRECTORATE
         */

        if (
            in_array(
                $service,
                ['all', 'schedule_request'],
                true
            ) &&
            $this->can(
                $actor,
                'approval.directorate.view'
            )
        ) {

            $query = EventScheduleRequest::query()
                ->with('requester');

            $this->applyPeriod(
                $query,
                ['reviewed_at'],
                $start,
                $end
            );

            foreach (
                $query->lazyById(200) as $item
            ) {
                yield $this->normalizeSchedule($item);
            }
        }
    }

    /*
    |--------------------------------------------------------------------------
    | REPORT HELPERS
    |--------------------------------------------------------------------------
    */

    private function stamp(
        mixed $value
    ): ?string {

        return $this->calculator->formatTimestamp(
            $this->calculator->parse($value)
        );
    }

    private function finishValue(
        string $service,
        array $item
    ): mixed {

        $status = $item['status'] ?? '';

        if ($service === 'schedule_request') {
            return null;
        }

        if ($service === 'borrowing') {

            if (!in_array(
                $status,
                ['borrowed', 'returned', 'completed'],
                true
            )) {
                return null;
            }

            return $item['borrowed_at'] ?? null;
        }

        return $status === 'completed'
            ? ($item['completed_at'] ?? null)
            : null;
    }

    private function evidenceLabel(
        string $service,
        array $item
    ): string {

        if ($service === 'humas') {

            $parts = array_filter([
                $item['result_file_name'] ?? null,
                $item['result_link'] ?? null,
            ]);

            return $parts
                ? implode(' | ', $parts)
                : 'Tidak tersedia';
        }

        return $this->clean(
            $item['handover_evidence_name'] ?? null,
            'Tidak tersedia'
        );
    }

    private function average(
        int $total,
        int $count
    ): string {

        return $count > 0
            ? $this->calculator->formatDuration(
                (int) round($total / $count)
            )
            : '-';
    }

    /*
    |--------------------------------------------------------------------------
    | PUBLIC REPORT ENTRY
    |--------------------------------------------------------------------------
    */

    public function buildFor(
        User $actor,
        string $from,
        string $to,
        string $service = 'all',
        string $unitFilter = 'all',
        bool $forExcel = false
    ): array {

        $this->validateAccess($actor);

        if (
            $service !== 'all' &&
            !isset(self::LABELS[$service])
        ) {
            throw new InvalidArgumentException(
                'Layanan SLA tidak valid.'
            );
        }

        if (!preg_match(
            '/^(all|unknown|id:[1-9][0-9]*)$/',
            $unitFilter
        )) {
            throw new InvalidArgumentException(
                'Filter unit tidak valid.'
            );
        }

        [$start, $end] =
            $this->bounds($from, $to);

        return $this->buildTables(
            $this->loadRows(
                $actor,
                $start,
                $end,
                $service
            ),
            $start,
            $end,
            $unitFilter,
            $forExcel
        );
    }

    /*
    |--------------------------------------------------------------------------
    | BUILD REPORT TABLES
    |--------------------------------------------------------------------------
    */

    private function revisionDateColumns(
        array $item
    ): array {

        $history = $item['revision_dates'] ?? [];

        /*
         * Fallback untuk transaksi lama yang memiliki
         * timestamp revisi tetapi belum memiliki history.
         */

        if (
            empty($history) &&
            !empty($item['revision_requested_at'])
        ) {
            $history = [
                [
                    'requested_at' =>
                        $item['revision_requested_at'],

                    'resubmitted_at' =>
                        $item['resubmitted_at'] ?? null,
                ],
            ];
        }

        if (empty($history)) {
            return ['-', '-'];
        }

        $revisionDates = [];
        $resubmissionDates = [];

        $multiple = count($history) > 1;

        foreach ($history as $index => $revision) {

            $prefix = $multiple
                ? ($index + 1) . '. '
                : '';

            $revisionDates[] =
                $prefix .
                (
                    $this->stamp(
                        $revision['requested_at'] ?? null
                    ) ?: '-'
                );

            $resubmissionDates[] =
                $prefix .
                (
                    $this->stamp(
                        $revision['resubmitted_at'] ?? null
                    ) ?: '-'
                );
        }

        return [
            implode("\n", $revisionDates),
            implode("\n", $resubmissionDates),
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | BUILD SIMPLIFIED SLA REPORT
    |--------------------------------------------------------------------------
    |
    | Sheet 1: Ringkasan SLA
    | Sheet 2: Detail SLA
    |
    | Satu transaksi = satu baris.
    |
    */

    private function buildTables(
        iterable $items,
        DateTimeImmutable $start,
        DateTimeImmutable $end,
        string $unitFilter,
        bool $forExcel = false
    ): array {

        $summary = [];
        $detail = [];

        $groups = [];
        $seen = [];
        $hasResultRevisions = false;

        foreach ($items as $item) {

            if (!$this->unitMatches(
                $item,
                $unitFilter
            )) {
                continue;
            }

            $type = $item['service'];

            if (!isset(self::LABELS[$type])) {
                continue;
            }

            $uniqueKey =
                $type . ':' . $item['id'];

            if (isset($seen[$uniqueKey])) {
                continue;
            }

            /*
             * Gunakan mesin SLA existing.
             * Tidak membuat rumus durasi baru.
             */

            $result = $this->calculator->calculate(
                $type,
                $item
            );

            $approvedStatus = in_array(
                $item['status'] ?? '',
                [
                    'approved',
                    'borrowed',
                    'returned',
                    'completed',
                ],
                true
            );

            $approvedAt = $approvedStatus
                ? (
                    $type === 'schedule_request'
                        ? ($item['reviewed_at'] ?? null)
                        : ($item['approved_at'] ?? null)
                )
                : null;

            $finishedAt = $this->finishValue(
                $type,
                $item
            );

            /*
             * Periode tetap mengikuti tanggal approval
             * atau penyelesaian pelayanan.
             */

            $approvalInPeriod = $this->inPeriod(
                $approvedAt,
                $start,
                $end
            );

            $serviceInPeriod =
                $type !== 'schedule_request' &&
                $this->inPeriod(
                    $finishedAt,
                    $start,
                    $end
                );

            if (
                !$approvalInPeriod &&
                !$serviceInPeriod
            ) {
                continue;
            }

            $seen[$uniqueKey] = true;

            $name = $this->clean(
                $item['requester'] ?? null
            );

            $unit = $this->clean(
                $item['unit'] ?? null
            );

            $label = $this->clean(
                $item['subservice'] ?? null,
                self::LABELS[$type]
            );

            $targets = app(ServiceSlaTargets::class)->evaluate($item, $result);

            $lateInPeriod =
                ($approvalInPeriod && $targets['approval'] === true) ||
                ($serviceInPeriod && $targets['service'] === true);

            $finalSubmitted = $result['latest_submitted_at'];
            [$revisionDates] = $this->revisionDateColumns($item);
            $groupKey = $type . ':' . $label;
            $groupId = $groups[$groupKey]['excel_id'] ?? count($groups) + 1;

            $approvalSeconds =
                $result['approval_seconds'];

            $serviceSeconds =
                $result['service_seconds'];

            /*
             * DETAIL SLA
             *
             * Seluruh tahapan digabung menjadi satu baris.
             */

            $detail[] = [
                $name,

                $unit,

                $label,

                $finalSubmitted ?: '-',

                $revisionDates,

                $result['approved_at'] ?: '-',

                $approvalSeconds !== null
                    ? $result['approval_duration']
                    : '-',

                $type !== 'schedule_request'
                    ? (
                        $result['service_started_at']
                        ?: '-'
                    )
                    : '-',

                $type !== 'schedule_request'
                    ? (
                        $this->stamp($finishedAt)
                        ?: '-'
                    )
                    : '-',

                $type !== 'schedule_request' &&
                $serviceSeconds !== null
                    ? $result['service_duration']
                    : '-',
                $item['code'] ?? '-',
                $targets['any'] === null ? '' : ($targets['any'] ? 'Ya' : 'Tidak'),
            ];

            /*
             * RINGKASAN SLA
             *
             * Jumlah pengajuan dihitung sekali.
             * Jumlah data valid hanya digunakan secara
             * internal sebagai pembagi rata-rata.
             */

            if ($forExcel) {
                $detail[array_key_last($detail)][] = [
                    $approvalSeconds, $serviceSeconds,
                    (int) $approvalInPeriod, (int) $serviceInPeriod, $groupId,
                    $targets['approval_target'], $targets['service_target'],
                    (int) $targets['service_applicable'],
                ];
            }

            $history = $item['result_revision_history'] ?? [];
            $hasResultRevisions = $hasResultRevisions || count($history) > 0;

            $requested = [];
            $notes = [];
            $resolved = [];

            foreach ($history as $index => $revision) {
                $prefix = ($index + 1) . '. ';
                $requested[] = $prefix . ($this->stamp($revision['requested_at'] ?? null) ?: '-');
                $notes[] = $prefix . ($revision['note'] ?? '-');
                $resolved[] = $prefix . ($this->stamp($revision['resolved_at'] ?? null) ?: '-');
            }

            $detail[array_key_last($detail)][] = [
                $requested ? implode("\n", $requested) : '-',
                $notes ? implode("\n", $notes) : '-',
                $resolved ? implode("\n", $resolved) : '-',
            ];

            $groups[$groupKey] ??= [

                'label' => $label,
                'excel_id' => $groupId,

                'request_count' => 0,
                'late_count' => 0,

                'approval_total' => 0,

                'approval_count' => 0,

                'service_total' => 0,

                'service_count' => 0,

                'service_applicable' =>
                    $type !== 'schedule_request',
            ];

            $groups[$groupKey]['request_count']++;
            $groups[$groupKey]['late_count'] += (int) $lateInPeriod;

            if (
                $approvalInPeriod &&
                $approvalSeconds !== null
            ) {

                $groups[$groupKey]['approval_count']++;

                $groups[$groupKey]['approval_total'] +=
                    $approvalSeconds;
            }

            if (
                $serviceInPeriod &&
                $serviceSeconds !== null
            ) {

                $groups[$groupKey]['service_count']++;

                $groups[$groupKey]['service_total'] +=
                    $serviceSeconds;
            }
        }

        /*
         * SUMMARY OUTPUT
         */

        foreach ($groups as $group) {

            $summary[] = [

                $group['label'],

                $group['request_count'],

                $this->average(
                    $group['approval_total'],
                    $group['approval_count']
                ),

                $group['service_applicable']
                    ? $this->average(
                        $group['service_total'],
                        $group['service_count']
                    )
                    : '-',
                $group['late_count'],
            ];
            if ($forExcel) {
                $summary[array_key_last($summary)][] = $group['excel_id'];
            }
        }

        /*
         * Urutkan berdasarkan nama subpelayanan.
         */

        usort(
            $summary,
            fn ($a, $b) =>
                strnatcasecmp($a[0], $b[0])
        );

        /*
         * Detail diurutkan berdasarkan pengajuan terbaru.
         */

        usort(
            $detail,
            fn ($a, $b) =>
                strcmp($b[3], $a[3])
        );

        /*
         * Hanya dua sheet.
         */

        return [

            [
                'name' => 'Ringkasan SLA',

                'headers' => [
                    'Sub Pelayanan',

                    'Jumlah Pengajuan',

                    'Rata-rata Durasi Approval',

                    'Rata-rata Durasi Pelayanan / Pekerjaan',
                    'Jumlah Pengajuan Melebihi SLA',
                ],

                'rows' => $forExcel ? array_map(fn ($r) => array_slice($r, 0, 5), $summary) : $summary,
                ...($forExcel ? ['groups' => array_column($summary, 5)] : []),
            ],

            [
                'name' => 'Detail SLA',

                'headers' => [
                    'Nama',

                    'Unit',

                    'Sub Pelayanan',

                    'Tanggal Pengajuan',

                    'Tanggal Revisi',

                    'Tanggal Approve',

                    'Durasi Pengajuan - Approve',

                    'Tanggal Mulai Layanan / Pekerjaan',

                    'Tanggal Selesai',

                    'Durasi Pelayanan / Pekerjaan',
                    'Nomor Tiket',
                    'Melebihi SLA',
                    ...($hasResultRevisions ? [
                        'Tanggal Permintaan Revisi Hasil',
                        'Catatan Revisi Hasil',
                        'Tanggal Pengiriman Hasil Revisi',
                    ] : []),
                ],

                'rows' => array_map(fn ($r) => array_merge(
                    array_slice($r, 0, 12),
                    $hasResultRevisions ? $r[$forExcel ? 13 : 12] : []
                ), $detail),
                ...($forExcel ? ['metrics' => array_column($detail, 12)] : []),
            ],
        ];
    }
}
