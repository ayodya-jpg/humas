<?php

namespace App\Services;

use App\Models\HumasServiceRequest;

class HumasResultReport
{
    /**
     * Mengolah status dan riwayat revisi hasil HUMAS.
     */
    public static function data(
        HumasServiceRequest $item
    ): array {
        $revisions = $item->relationLoaded('resultRevisions')
            ? $item->resultRevisions
            : $item->resultRevisions()->get();

        $revisions = $revisions
            ->sortBy('revision_number')
            ->values();

        $pending = $revisions->contains(
            fn ($revision) =>
                $revision->resolved_at === null
        );

        $first = $revisions->first();
        $latest = $revisions->last();

        /*
         * Status aktual pelayanan.
         *
         * Status completed pada database merupakan
         * status pengiriman hasil awal.
         *
         * Jika masih terdapat revisi terbuka,
         * status pelayanan menjadi result_revision.
         */

        $status = $pending
            ? 'result_revision'
            : $item->status;

        /*
         * Pengiriman hasil pertama.
         */

        $initialResultAt = $item->completed_at;

        $initialResultLink = $first
            ? $first->previous_result_link
            : $item->result_link;

        /*
         * Penyelesaian terakhir.
         *
         * Tidak boleh dianggap selesai apabila
         * masih terdapat permintaan revisi terbuka.
         */

        $completedAt = null;

        if (!$pending && $item->status === 'completed') {
            $completedAt = $latest
                ? $latest->resolved_at
                : $item->completed_at;
        }

        /*
         * Riwayat seluruh revisi hasil.
         */

        $history = $revisions->map(
            fn ($revision) => [
                'id' => $revision->id,

                'number' =>
                    (int) $revision->revision_number,

                'requested_at' =>
                    $revision->requested_at?->toISOString(),

                'resolved_at' =>
                    $revision->resolved_at?->toISOString(),

                'requested_by' =>
                    $revision->requested_by,

                'resolved_by' =>
                    $revision->resolved_by,

                'note' =>
                    $revision->revision_note,

                'previous_result_link' =>
                    $revision->previous_result_link,

                'previous_result_note' =>
                    $revision->previous_result_note,

                'previous_result_file_name' =>
                    $revision->previous_result_file_name,

                'result_link' =>
                    $revision->result_link,

                'result_note' =>
                    $revision->result_note,

                'result_file_name' =>
                    $revision->result_file_name,

                'has_previous_file' =>
                    !empty(
                        $revision->previous_result_file_path
                    ),

                'has_result_file' =>
                    !empty(
                        $revision->result_file_path
                    ),

                'status' =>
                    $revision->resolved_at
                        ? 'completed'
                        : 'pending',
            ]
        )->all();

        return [
            'status' => $status,

            'workflow_status' => $status,

            'original_status' => $item->status,

            'has_pending_result_revision' =>
                $pending,

            'initial_result_at' =>
                $initialResultAt?->toISOString(),

            'initial_result_link' =>
                $initialResultLink,

            'completed_at' =>
                $completedAt?->toISOString(),

            'latest_result_link' =>
                $item->result_link,

            'result_revision_count' =>
                $revisions->count(),

            'completed_result_revision_count' =>
                $revisions->filter(
                    fn ($revision) =>
                        $revision->resolved_at !== null
                )->count(),

            'pending_result_revision_count' =>
                $revisions->filter(
                    fn ($revision) =>
                        $revision->resolved_at === null
                )->count(),

            'latest_result_revision_at' =>
                $latest?->requested_at?->toISOString(),

            'latest_result_resolved_at' =>
                $latest?->resolved_at?->toISOString(),

            'latest_result_revision_note' =>
                $latest?->revision_note,

            'result_revision_history' =>
                $history,
        ];
    }

    /**
     * Membentuk respons API untuk frontend.
     *
     * Detail existing masih menggunakan status
     * database untuk menentukan tindakan admin.
     *
     * Frontend menggunakan workflow_status
     * untuk menampilkan status pelayanan aktual.
     */
    public static function payload(
        HumasServiceRequest $item,
        bool $detail = false
    ): array {
        $report = self::data($item);

        $payload = array_replace(
            $item->withoutRelations()->toArray(),
            $report
        );

        if ($item->relationLoaded('user')) {
            $payload['user'] = $item->user;
        }

        if ($detail) {
            $payload['status'] = $item->status;
        } else {
            unset(
                $payload['result_revision_history']
            );
        }

        return $payload;
    }

    /**
     * Menghasilkan informasi revisi untuk Excel.
     */
    public static function excelData(
        HumasServiceRequest $item
    ): array {
        $report = self::data($item);

        $requestedDates = [];
        $resolvedDates = [];
        $notes = [];

        foreach (
            $report['result_revision_history']
            as $revision
        ) {
            $prefix =
                $revision['number'] . '. ';

            $requestedDates[] =
                $prefix .
                self::formatDateTime(
                    $revision['requested_at']
                );

            $resolvedDates[] =
                $prefix .
                self::formatDateTime(
                    $revision['resolved_at']
                );

            $notes[] =
                $prefix .
                ($revision['note'] ?: '-');
        }

        return array_replace(
            $report,
            [
                'result_revision_dates' =>
                    $requestedDates
                        ? implode("\n", $requestedDates)
                        : '-',

                'result_revision_notes' =>
                    $notes
                        ? implode("\n", $notes)
                        : '-',

                'result_revision_resolved_dates' =>
                    $resolvedDates
                        ? implode("\n", $resolvedDates)
                        : '-',
            ]
        );
    }

    /**
     * Format tanggal dan waktu Excel.
     */
    private static function formatDateTime(
        mixed $value
    ): string {
        if (!$value) {
            return '-';
        }

        try {
            return \Illuminate\Support\Carbon::parse(
                $value
            )
                ->setTimezone('Asia/Jakarta')
                ->format('d-m-Y H:i:s');

        } catch (\Exception $error) {
            return '-';
        }
    }
}
