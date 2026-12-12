<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\Response;

class DashboardExcelService
{
    /*
    |--------------------------------------------------------------------------
    | Warna Export
    |--------------------------------------------------------------------------
    */

    private const COLOR_TITLE = 'FF991B1B';

    private const COLOR_HEADER = 'FFB91C1C';

    private const COLOR_SECTION = 'FFFEE2E2';

    private const COLOR_SECTION_TEXT = 'FF7F1D1D';

    private const COLOR_ROW_ALT = 'FFF8FAFC';

    private const COLOR_BORDER = 'FFE2E8F0';

    private const COLOR_LINK = 'FF2563EB';

    private const COLOR_WHITE = 'FFFFFFFF';

    private const COLOR_BLACK = 'FF000000';

    public function download(
        Collection $requests,
        array $summary,
        array $filters,
        array $report = []
    ): Response {
        $spreadsheet =
            new Spreadsheet();

        /*
        |--------------------------------------------------------------------------
        | Ringkasan
        |--------------------------------------------------------------------------
        */

        $summarySheet =
            $spreadsheet
                ->getActiveSheet();

        $summarySheet
            ->setTitle(
                'Ringkasan'
            );

        $this->buildSummarySheet(
            $summarySheet,
            $summary,
            $filters,
            $requests
        );

        /*
        |--------------------------------------------------------------------------
        | Semua Layanan
        |--------------------------------------------------------------------------
        */

        $allSheet =
            $spreadsheet
                ->createSheet();

        $allSheet
            ->setTitle(
                'Semua Layanan'
            );

        $this->buildAllServicesSheet(
            $allSheet,
            $requests
        );

        /*
        |--------------------------------------------------------------------------
        | Merchandise
        |--------------------------------------------------------------------------
        */

        $merchandiseSheet =
            $spreadsheet
                ->createSheet();

        $merchandiseSheet
            ->setTitle(
                'Merchandise'
            );

        $this->buildMerchandiseSheet(
            $merchandiseSheet,
            $requests
                ->where(
                    'service',
                    'merchandise'
                )
                ->values()
        );

        /*
        |--------------------------------------------------------------------------
        | Layanan Humas
        |--------------------------------------------------------------------------
        */

        $humasSheet =
            $spreadsheet
                ->createSheet();

        $humasSheet
            ->setTitle(
                'Layanan Humas'
            );

        $this->buildHumasSheet(
            $humasSheet,
            $requests
                ->where(
                    'service',
                    'humas'
                )
                ->values()
        );

        /*
        |--------------------------------------------------------------------------
        | Peminjaman SEKPiM
        |--------------------------------------------------------------------------
        */

        $borrowingSheet =
            $spreadsheet
                ->createSheet();

        $borrowingSheet
            ->setTitle(
                'Peminjaman SEKPiM'
            );

        $this->buildBorrowingSheet(
            $borrowingSheet,
            $requests
                ->where('service', 'borrowing')
                ->values()
        );

        // Tambahan: semua sheet baru berada pada workbook yang sama.
        $this->appendIntegratedSheets(
            $spreadsheet,
            $requests,
            $filters,
            $report
        );


        $spreadsheet
            ->setActiveSheetIndex(
                0
            );

        $startDate =
            $filters['start_date']
                ?? now()
                    ->subDays(29)
                    ->toDateString();

        $endDate =
            $filters['end_date']
                ?? now()
                    ->toDateString();

        $filename =
            sprintf(
                'Laporan_Dashboard_HUMAS_SEKPIM_%s_sd_%s.xlsx',
                $startDate,
                $endDate
            );

        /*
        |--------------------------------------------------------------------------
        | SAFE EXCEL DOWNLOAD
        |--------------------------------------------------------------------------
        |
        | Workbook diselesaikan terlebih dahulu sebelum
        | respons download dikirim kepada browser.
        |
        */

        $temporaryFile = tempnam(
            sys_get_temp_dir(),
            'humas_dashboard_'
        );

        if ($temporaryFile === false) {

            $spreadsheet->disconnectWorksheets();

            throw new \RuntimeException(
                'Gagal membuat file sementara untuk export Excel.'
            );

        }

        try {

            $writer = new Xlsx(
                $spreadsheet
            );

            /*
             * Tulis workbook ke file sementara.
             * Jangan langsung menulis ke php://output.
             */

            $writer->save(
                $temporaryFile
            );

            clearstatcache(
                true,
                $temporaryFile
            );

            $fileSize = filesize(
                $temporaryFile
            );

            if (
                $fileSize === false ||
                $fileSize <= 0
            ) {

                throw new \RuntimeException(
                    'File Excel yang dihasilkan kosong.'
                );

            }

            /*
             * File selesai dibuat.
             * Kirim menggunakan BinaryFileResponse.
             */

            $response = response()->download(
                $temporaryFile,
                $filename,
                [
                    'Content-Type' =>
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

                    'Cache-Control' =>
                        'private, no-cache, no-store, must-revalidate',

                    'Pragma' =>
                        'no-cache',

                    'X-Content-Type-Options' =>
                        'nosniff',
                ]
            );

            $response->deleteFileAfterSend(true);

            return $response;

        } catch (\Throwable $error) {

            if (is_file($temporaryFile)) {

                @unlink(
                    $temporaryFile
                );

            }

            throw $error;

        } finally {

            $spreadsheet->disconnectWorksheets();

        }
    }

    /*
    |--------------------------------------------------------------------------
    | RINGKASAN
    |--------------------------------------------------------------------------
    */

    public function downloadSla(
        array $tables,
        string $startDate,
        string $endDate
    ): Response {

        $book = new Spreadsheet();

        $temporaryFile = null;

        try {

            foreach ($tables as $table) {

                $this->addIntegratedTable(
                    $book,
                    $table['name'],
                    $table['headers'],
                    $table['rows']
                );
            }

            if (count($tables) > 0) {
                $book->removeSheetByIndex(0);
            }

            $this->applySlaFormulas($book, $tables);
            $book->setActiveSheetIndex(0);

            $temporaryFile = tempnam(
                sys_get_temp_dir(),
                'humas_sla_'
            );

            if ($temporaryFile === false) {
                throw new \RuntimeException(
                    'Gagal membuat file sementara SLA.'
                );
            }

            $writer = new Xlsx($book);

            $writer->save($temporaryFile);

            clearstatcache(true, $temporaryFile);

            if (
                !is_file($temporaryFile) ||
                filesize($temporaryFile) <= 0
            ) {
                throw new \RuntimeException(
                    'File SLA gagal dibuat.'
                );
            }

            $filename = sprintf(
                'Laporan_SLA_HUMAS_SEKPIM_%s_sd_%s.xlsx',
                $startDate,
                $endDate
            );

            return response()->download(
                $temporaryFile,
                $filename,
                [
                    'Content-Type' =>
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

                    'Cache-Control' =>
                        'private, no-cache, no-store, must-revalidate',

                    'X-Content-Type-Options' =>
                        'nosniff',
                ]
            )->deleteFileAfterSend(true);

        } catch (\Throwable $error) {

            if (
                is_string($temporaryFile) &&
                is_file($temporaryFile)
            ) {
                @unlink($temporaryFile);
            }

            throw $error;

        } finally {

            $book->disconnectWorksheets();
        }
    }

    private function buildSummarySheet(
        Worksheet $sheet,
        array $summary,
        array $filters,
        Collection $requests
    ): void {
        $sheet->mergeCells(
            'A1:D1'
        );

        $sheet->setCellValue(
            'A1',
            'LAPORAN DASHBOARD HUMAS & SEKPiM'
        );

        $sheet
            ->getStyle(
                'A1:D1'
            )
            ->getFill()
            ->setFillType(
                Fill::FILL_SOLID
            )
            ->getStartColor()
            ->setARGB(
                self::COLOR_TITLE
            );

        $sheet
            ->getStyle(
                'A1:D1'
            )
            ->getFont()
            ->setBold(
                true
            )
            ->setSize(
                16
            )
            ->getColor()
            ->setARGB(
                self::COLOR_WHITE
            );

        $sheet
            ->getStyle(
                'A1:D1'
            )
            ->getAlignment()
            ->setHorizontal(
                Alignment::HORIZONTAL_CENTER
            )
            ->setVertical(
                Alignment::VERTICAL_CENTER
            )
            ->setWrapText(
                true
            );

        $sheet
            ->getRowDimension(
                1
            )
            ->setRowHeight(
                30
            );

        /*
        |--------------------------------------------------------------------------
        | Informasi Filter
        |--------------------------------------------------------------------------
        */

        $sheet->setCellValue(
            'A2',
            'Periode'
        );

        $sheet->setCellValue(
            'B2',
            $this->formatPeriod(
                $filters[
                    'start_date'
                ] ?? null,
                $filters[
                    'end_date'
                ] ?? null
            )
        );

        $sheet->setCellValue(
            'A3',
            'Layanan'
        );

        $sheet->setCellValue(
            'B3',
            $this->serviceLabel(
                $filters[
                    'service'
                ] ?? 'all'
            )
        );

        $sheet->setCellValue(
            'A4',
            'Status'
        );

        $sheet->setCellValue(
            'B4',
            $this->statusLabel(
                $filters[
                    'status'
                ] ?? 'all'
            )
        );

        $sheet->setCellValue(
            'A5',
            'Waktu Export'
        );

        $sheet->setCellValue(
            'B5',
            now()->format(
                'd-m-Y H:i:s'
            )
        );

        $sheet
            ->getStyle(
                'A2:A5'
            )
            ->getFont()
            ->setBold(
                true
            );

        /*
        |--------------------------------------------------------------------------
        | Ringkasan Status
        |--------------------------------------------------------------------------
        */

        $this->setSectionHeader(
            $sheet,
            7,
            'Ringkasan Status',
            'D'
        );

        $summaryRows = [
            [
                'Total Pengajuan',
                $summary[
                    'total'
                ] ?? 0,
            ],

            [
                'Menunggu',
                $summary[
                    'pending'
                ] ?? 0,
            ],

            [
                'Perlu Revisi',
                $summary[
                    'revision'
                ] ?? 0,
            ],

            [
                'Disetujui',
                $summary[
                    'approved'
                ] ?? 0,
            ],

            [
                'Ditolak',
                $summary[
                    'rejected'
                ] ?? 0,
            ],

            [
                'Sedang Dipinjam',
                $summary[
                    'borrowed'
                ] ?? 0,
            ],

            [
                'Dikembalikan',
                $summary[
                    'returned'
                ] ?? 0,
            ],

            [
                'Selesai',
                $summary[
                    'completed'
                ] ?? 0,
            ],

            [
                'Selesai / Dikembalikan',
                $summary[
                    'finished'
                ] ?? 0,
            ],

            [
                'Total Kejadian Revisi Merchandise',
                $summary[
                    'total_revision_events'
                ] ?? 0,
            ],
        ];

        $row =
            8;

        foreach (
            $summaryRows as
            $summaryRow
        ) {
            $sheet->setCellValue(
                "A{$row}",
                $summaryRow[0]
            );

            $sheet->setCellValue(
                "B{$row}",
                $summaryRow[1]
            );

            $row++;
        }

        /*
        |--------------------------------------------------------------------------
        | Analisis Tambahan
        |--------------------------------------------------------------------------
        */

        $this->setSectionHeader(
            $sheet,
            19,
            'Analisis Tambahan',
            'D'
        );

        $total =
            (int) (
                $summary[
                    'total'
                ] ?? 0
            );

        $rejected =
            (int) (
                $summary[
                    'rejected'
                ] ?? 0
            );

        $revision =
            (int) (
                $summary[
                    'revision'
                ] ?? 0
            );

        $rejectionPercentage =
            $total > 0
                ? (
                    $rejected /
                    $total
                ) * 100
                : 0;

        $revisionPercentage =
            $total > 0
                ? (
                    $revision /
                    $total
                ) * 100
                : 0;

        $withUserEvidence =
            $requests
                ->filter(
                    fn (
                        array $item
                    ): bool =>
                        !empty(
                            $item[
                                'user_evidence_url'
                            ]
                        ) ||
                        !empty(
                            $item[
                                'user_reference_link'
                            ]
                        )
                )
                ->count();

        $withAdminEvidence =
            $requests
                ->filter(
                    fn (
                        array $item
                    ): bool =>
                        !empty(
                            $item[
                                'admin_evidence_url'
                            ]
                        ) ||
                        !empty(
                            $item[
                                'admin_result_link'
                            ]
                        ) ||
                        !empty(
                            $item[
                                'handover_evidence_url'
                            ]
                        ) ||
                        !empty(
                            $item[
                                'return_evidence_url'
                            ]
                        )
                )
                ->count();

        $sheet->setCellValue(
            'A20',
            'Persentase Penolakan'
        );

        $sheet->setCellValue(
            'B20',
            number_format(
                $rejectionPercentage,
                2,
                ',',
                '.'
            ) . '%'
        );

        $sheet->setCellValue(
            'A21',
            'Persentase Revisi Aktif'
        );

        $sheet->setCellValue(
            'B21',
            number_format(
                $revisionPercentage,
                2,
                ',',
                '.'
            ) . '%'
        );

        $sheet->setCellValue(
            'A22',
            'Pengajuan dengan Lampiran User'
        );

        $sheet->setCellValue(
            'B22',
            $withUserEvidence
        );

        $sheet->setCellValue(
            'A23',
            'Pengajuan dengan Bukti/Hasil Admin'
        );

        $sheet->setCellValue(
            'B23',
            $withAdminEvidence
        );

        /*
        |--------------------------------------------------------------------------
        | Distribusi Layanan
        |--------------------------------------------------------------------------
        */

        $this->setSectionHeader(
            $sheet,
            25,
            'Distribusi Layanan',
            'D'
        );

        $sheet->setCellValue(
            'A26',
            'Jenis Layanan'
        );

        $sheet->setCellValue(
            'B26',
            'Jumlah'
        );

        $this->styleHeader(
            $sheet,
            'A26:B26'
        );

        $serviceRows = [
            [
                'Merchandise',

                $requests
                    ->where(
                        'service',
                        'merchandise'
                    )
                    ->count(),
            ],

            [
                'Layanan Humas',

                $requests
                    ->where(
                        'service',
                        'humas'
                    )
                    ->count(),
            ],

            [
                'Peminjaman SEKPiM',
                $requests->where('service', 'borrowing')->count(),
            ],
            ['Request Kop, Amplop & Map', $requests->where('service', 'asset_request')->count()],
            ['Pengajuan Jadwal Direktorat', $requests->where('service', 'schedule_request')->count()],
        ];

        $serviceRow =
            27;

        foreach (
            $serviceRows as
            $serviceData
        ) {
            $sheet->setCellValue(
                "A{$serviceRow}",
                $serviceData[0]
            );

            $sheet->setCellValue(
                "B{$serviceRow}",
                $serviceData[1]
            );

            $serviceRow++;
        }

        $sheet
            ->getColumnDimension(
                'A'
            )
            ->setWidth(
                42
            );

        $sheet
            ->getColumnDimension(
                'B'
            )
            ->setWidth(
                34
            );

        $sheet
            ->getColumnDimension(
                'C'
            )
            ->setWidth(
                18
            );

        $sheet
            ->getColumnDimension(
                'D'
            )
            ->setWidth(
                18
            );

        $sheet
            ->getStyle(
                'A1:D29'
            )
            ->getAlignment()
            ->setVertical(
                Alignment::VERTICAL_CENTER
            )
            ->setWrapText(
                true
            );
    }

    /*
    |--------------------------------------------------------------------------
    | SEMUA LAYANAN
    |--------------------------------------------------------------------------
    */

    private function buildAllServicesSheet(
        Worksheet $sheet,
        Collection $requests
    ): void {
        $headers = [
            'No',
            'Kode Pengajuan',
            'Jenis Layanan',
            'Nama Pemohon',
            'Email Pemohon',
            'Unit / Instansi',
            'Judul / Kegiatan',

            'Nama PIC',
            'Nomor PIC',
            'Tanggal Pengambilan Merchandise',

            'Tanggal Pengajuan',
            'Status',

            'Jumlah Revisi',
            'Revisi Terakhir',
            'Alasan Revisi Terakhir',
            'Riwayat Semua Revisi',

            'Tanggal Disetujui',
            'Tanggal Ditolak',
            'Tanggal Selesai',

            'Alasan Penolakan',
            'Catatan Admin',
            'Catatan Hasil Admin',

            'Lampiran User',
            'Link Referensi User',

            'File / Bukti Admin',
            'Link Hasil Admin',

            'Bukti Serah Terima',
            'Bukti Pengembalian',

            'Detail Pengajuan',
        ];

        $this->writeHeaders(
            $sheet,
            $headers
        );

        $row =
            2;

        foreach (
            $requests->values()
            as $index =>
            $item
        ) {
            $sheet->setCellValue(
                "A{$row}",
                $index + 1
            );

            $sheet->setCellValue(
                "B{$row}",
                $item[
                    'code'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "C{$row}",
                $item[
                    'service_label'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "D{$row}",
                $item[
                    'requester'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "E{$row}",
                $item[
                    'requester_email'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "F{$row}",
                $item[
                    'unit'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "G{$row}",
                $item[
                    'title'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "H{$row}",
                $item[
                    'pic_name'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "I{$row}",
                $item[
                    'pic_phone'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "J{$row}",
                $this->formatDate(
                    $item[
                        'pickup_date'
                    ] ?? null
                )
            );

            $sheet->setCellValue(
                "K{$row}",
                $this->formatDateTime(
                    $item[
                        'submitted_at'
                    ] ?? null
                )
            );

            $sheet->setCellValue(
                "L{$row}",
                $this->statusLabel(
                    $item[
                        'status'
                    ] ?? null
                )
            );

            $sheet->setCellValue(
                "M{$row}",
                $item[
                    'revision_count'
                ] ?? 0
            );

            $sheet->setCellValue(
                "N{$row}",
                $this->formatDateTime(
                    $item[
                        'latest_revision_at'
                    ] ?? null
                )
            );

            $sheet->setCellValue(
                "O{$row}",
                $item[
                    'latest_revision_reason'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "P{$row}",
                $item[
                    'revision_history_text'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "Q{$row}",
                $this->formatDateTime(
                    $item[
                        'approved_at'
                    ] ?? null
                )
            );

            $sheet->setCellValue(
                "R{$row}",
                $this->formatDateTime(
                    $item[
                        'rejected_at'
                    ] ?? null
                )
            );

            $sheet->setCellValue(
                "S{$row}",
                $this->formatDateTime(
                    $item[
                        'completed_at'
                    ] ?? null
                )
            );

            $sheet->setCellValue(
                "T{$row}",
                $item[
                    'rejection_reason'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "U{$row}",
                $item[
                    'admin_note'
                ] ?? '-'
            );

            $sheet->setCellValue(
                "V{$row}",
                $item[
                    'admin_result_note'
                ] ?? '-'
            );

            $this->setHyperlinkCell(
                $sheet,
                "W{$row}",
                $item[
                    'user_evidence_url'
                ] ?? null,
                'Buka Lampiran User'
            );

            $this->setHyperlinkCell(
                $sheet,
                "X{$row}",
                $item[
                    'user_reference_link'
                ] ?? null,
                'Buka Referensi'
            );

            $this->setHyperlinkCell(
                $sheet,
                "Y{$row}",
                $item[
                    'admin_evidence_url'
                ] ?? null,
                'Buka File Admin'
            );

            $this->setHyperlinkCell(
                $sheet,
                "Z{$row}",
                $item[
                    'admin_result_link'
                ] ?? null,
                'Buka Hasil Admin'
            );

            $this->setHyperlinkCell(
                $sheet,
                "AA{$row}",
                $item[
                    'handover_evidence_url'
                ] ?? null,
                'Buka Serah Terima'
            );

            $this->setHyperlinkCell(
                $sheet,
                "AB{$row}",
                $item[
                    'return_evidence_url'
                ] ?? null,
                'Buka Pengembalian'
            );

            $this->setHyperlinkCell(
                $sheet,
                "AC{$row}",
                $item[
                    'detail_url'
                ] ?? null,
                'Buka Detail'
            );

            $this->styleBodyRow(
                $sheet,
                $row,
                count(
                    $headers
                )
            );

            $row++;
        }

        $this->finishOldStyleTable(
            $sheet,
            $headers,
            $row - 1
        );

        $this->applyAllServicesWidths(
            $sheet
        );
    }

    /*
    |--------------------------------------------------------------------------
    | MERCHANDISE
    |--------------------------------------------------------------------------
    */

    private function buildMerchandiseSheet(
        Worksheet $sheet,
        Collection $requests
    ): void {
        $headers = [
            'No',
            'Kode Pengajuan',
            'Nama Pemohon',
            'Email Pemohon',

            'Nama Kegiatan',
            'Tanggal Kegiatan',

            'Nama PIC',
            'Nomor PIC',
            'Tanggal Pengambilan Merchandise',

            'Instansi Tamu',
            'Nama Tamu',
            'Jabatan Tamu',

            'Daftar Merchandise',
            'Total Kuantitas',

            'Tanggal Pengajuan',
            'Status',

            'Jumlah Revisi',
            'Tanggal Revisi Terakhir',
            'Tanggal Submit Ulang Terakhir',
            'Alasan Revisi Terakhir',
            'Riwayat Semua Revisi',

            'Tanggal Disetujui',
            'Tanggal Ditolak',
            'Tanggal Selesai',

            'Alasan Penolakan',
            'Catatan Pemohon',
            'Catatan Admin',

            'Bukti / Lampiran User',
            'Link Bukti User',

            'Bukti Admin',

            'Detail Pengajuan',
        ];

        $this->writeHeaders(
            $sheet,
            $headers
        );

        $row =
            2;

        foreach (
            $requests->values()
            as $index =>
            $item
        ) {
            $values = [
                $index + 1,

                $item[
                    'code'
                ] ?? '-',

                $item[
                    'requester'
                ] ?? '-',

                $item[
                    'requester_email'
                ] ?? '-',

                $item[
                    'title'
                ] ?? '-',

                $this->formatDate(
                    $item[
                        'activity_date'
                    ] ?? null
                ),

                $item[
                    'pic_name'
                ] ?? '-',

                $item[
                    'pic_phone'
                ] ?? '-',

                $this->formatDate(
                    $item[
                        'pickup_date'
                    ] ?? null
                ),

                $item[
                    'institution_name'
                ] ?? '-',

                $item[
                    'guest_name'
                ] ?? '-',

                $item[
                    'guest_position'
                ] ?? '-',

                $item[
                    'items_text'
                ] ?? '-',

                $item[
                    'total_quantity'
                ] ?? 0,

                $this->formatDateTime(
                    $item[
                        'submitted_at'
                    ] ?? null
                ),

                $this->statusLabel(
                    $item[
                        'status'
                    ] ?? null
                ),

                $item[
                    'revision_count'
                ] ?? 0,

                $this->formatDateTime(
                    $item[
                        'latest_revision_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'latest_resubmitted_at'
                    ] ?? null
                ),

                $item[
                    'latest_revision_reason'
                ] ?? '-',

                $item[
                    'revision_history_text'
                ] ?? '-',

                $this->formatDateTime(
                    $item[
                        'approved_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'rejected_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'completed_at'
                    ] ?? null
                ),

                $item[
                    'rejection_reason'
                ] ?? '-',

                $item[
                    'user_note'
                ] ?? '-',

                $item[
                    'admin_note'
                ] ?? '-',
            ];

            foreach (
                $values as
                $columnIndex =>
                $value
            ) {
                $column =
                    Coordinate::stringFromColumnIndex(
                        $columnIndex +
                        1
                    );

                $sheet->setCellValue(
                    "{$column}{$row}",
                    $value
                );
            }

            $this->setHyperlinkCell(
                $sheet,
                "AB{$row}",
                $item[
                    'user_evidence_url'
                ] ?? null,
                'Buka File User'
            );

            $this->setHyperlinkCell(
                $sheet,
                "AC{$row}",
                $item[
                    'user_reference_link'
                ] ?? null,
                'Buka Link User'
            );

            $this->setHyperlinkCell(
                $sheet,
                "AD{$row}",
                $item[
                    'admin_evidence_url'
                ] ?? null,
                'Buka Bukti Admin'
            );

            $this->setHyperlinkCell(
                $sheet,
                "AE{$row}",
                $item[
                    'detail_url'
                ] ?? null,
                'Buka Detail'
            );

            $this->styleBodyRow(
                $sheet,
                $row,
                count(
                    $headers
                )
            );

            $row++;
        }

        $this->finishOldStyleTable(
            $sheet,
            $headers,
            $row - 1
        );

        $this->applyMerchandiseWidths(
            $sheet
        );
    }

    /*
    |--------------------------------------------------------------------------
    | LAYANAN HUMAS
    |--------------------------------------------------------------------------
    */

    private function buildHumasSheet(
        Worksheet $sheet,
        Collection $requests
    ): void {
        $headers = [
            'No',
            'Kode Request',

            'Nama Pemohon',
            'Email Pemohon',

            'Nama Unit / Prodi',
            'Kontak WhatsApp PIC',

            'Detail Kegiatan',
            'Jenis Layanan Humas',
            'Lokasi Acara',

            'Pelaksanaan Kegiatan',
            'Waktu Pengajuan',

            'Status',

            'Tanggal Disetujui',
            'Tanggal Ditolak',
            'Tanggal Selesai',

            'Alasan Penolakan',
            'Catatan Admin',

            'Lampiran / Brief Kegiatan',
            'Link Referensi User',

            'File Hasil Admin',
            'Link Hasil Humas',
            'Catatan Hasil Humas',

            'Detail Pengajuan',
        ];

        $this->writeHeaders(
            $sheet,
            $headers
        );

        $row =
            2;

        foreach (
            $requests->values()
            as $index =>
            $item
        ) {
            $values = [
                $index + 1,

                $item[
                    'code'
                ] ?? '-',

                $item[
                    'requester'
                ] ?? '-',

                $item[
                    'requester_email'
                ] ?? '-',

                $item[
                    'unit'
                ] ?? '-',

                $item[
                    'pic_whatsapp'
                ] ?? '-',

                $item[
                    'activity_detail'
                ] ?? '-',

                /*
                 * coverage_label sudah dinormalisasi
                 * DashboardController.
                 *
                 * REQUEST DESIGN INSTAGRAM
                 * → Request Design Instagram
                 *
                 * PUBLIKASI MEDIA MASSA
                 * → Publikasi Media Massa
                 *
                 * SOCIAL MEDIA legacy
                 * → Social Media (Data Lama)
                 */
                $item[
                    'coverage_label'
                ] ??
                $item[
                    'title'
                ] ??
                '-',

                $item[
                    'event_location'
                ] ?? '-',

                $this->formatDate(
                    $item[
                        'event_date'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'submitted_at'
                    ] ?? null
                ),

                $this->statusLabel(
                    $item[
                        'status'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'approved_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'rejected_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'completed_at'
                    ] ?? null
                ),

                $item[
                    'rejection_reason'
                ] ?? '-',

                $item[
                    'admin_note'
                ] ?? '-',
            ];

            foreach (
                $values as
                $columnIndex =>
                $value
            ) {
                $column =
                    Coordinate::stringFromColumnIndex(
                        $columnIndex +
                        1
                    );

                $sheet->setCellValue(
                    "{$column}{$row}",
                    $value
                );
            }

            /*
             * R = Lampiran / Brief User
             */
            $this->setHyperlinkCell(
                $sheet,
                "R{$row}",
                $item[
                    'user_evidence_url'
                ] ?? null,
                'Buka Lampiran / Brief'
            );

            /*
             * S = Link Referensi User
             */
            $this->setHyperlinkCell(
                $sheet,
                "S{$row}",
                $item[
                    'user_reference_link'
                ] ?? null,
                'Buka Referensi'
            );

            /*
             * T = File Hasil Admin
             */
            $this->setHyperlinkCell(
                $sheet,
                "T{$row}",
                $item[
                    'admin_evidence_url'
                ] ?? null,
                'Buka File Hasil'
            );

            /*
             * U = Link Hasil Humas
             */
            $this->setHyperlinkCell(
                $sheet,
                "U{$row}",
                $item[
                    'admin_result_link'
                ] ?? null,
                'Buka Hasil Humas'
            );

            /*
             * V = Catatan Hasil
             */
            $sheet->setCellValue(
                "V{$row}",
                $item[
                    'admin_result_note'
                ] ?? '-'
            );

            /*
             * W = Detail
             */
            $this->setHyperlinkCell(
                $sheet,
                "W{$row}",
                $item[
                    'detail_url'
                ] ?? null,
                'Buka Detail'
            );

            $this->styleBodyRow(
                $sheet,
                $row,
                count(
                    $headers
                )
            );

            $row++;
        }

        $this->finishOldStyleTable(
            $sheet,
            $headers,
            $row - 1
        );

        $this->applyHumasWidths(
            $sheet
        );
    }

    /*
    |--------------------------------------------------------------------------
    | PEMINJAMAN SEKPiM
    |--------------------------------------------------------------------------
    */

    private function buildBorrowingSheet(
        Worksheet $sheet,
        Collection $requests
    ): void {
        $headers = [
            'No',
            'Kode Peminjaman',

            'Nama Pemohon',
            'Email Pemohon',

            'Keperluan',

            'Tanggal Pinjam',
            'Tanggal Kembali',

            'Daftar Barang',
            'Total Kuantitas',

            'Tanggal Pengajuan',
            'Status',

            'Tanggal Disetujui',
            'Tanggal Ditolak',

            'Tanggal Dipinjam',
            'Tanggal Dikembalikan',

            'Alasan Penolakan',
            'Catatan Admin',

            'Bukti User',
            'Link Referensi User',

            'Bukti Serah Terima Admin',
            'Bukti Pengembalian Admin',

            'Detail Pengajuan',
        ];

        $this->writeHeaders(
            $sheet,
            $headers
        );

        $row =
            2;

        foreach (
            $requests->values()
            as $index =>
            $item
        ) {
            $values = [
                $index + 1,

                $item[
                    'code'
                ] ?? '-',

                $item[
                    'requester'
                ] ?? '-',

                $item[
                    'requester_email'
                ] ?? '-',

                $item[
                    'title'
                ] ?? '-',

                $this->formatDate(
                    $item[
                        'borrow_date'
                    ] ?? null
                ),

                $this->formatDate(
                    $item[
                        'return_date'
                    ] ?? null
                ),

                $item[
                    'items_text'
                ] ?? '-',

                $item[
                    'total_quantity'
                ] ?? 0,

                $this->formatDateTime(
                    $item[
                        'submitted_at'
                    ] ?? null
                ),

                $this->statusLabel(
                    $item[
                        'status'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'approved_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'rejected_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'borrowed_at'
                    ] ?? null
                ),

                $this->formatDateTime(
                    $item[
                        'returned_at'
                    ] ?? null
                ),

                $item[
                    'rejection_reason'
                ] ?? '-',

                $item[
                    'admin_note'
                ] ?? '-',
            ];

            foreach (
                $values as
                $columnIndex =>
                $value
            ) {
                $column =
                    Coordinate::stringFromColumnIndex(
                        $columnIndex +
                        1
                    );

                $sheet->setCellValue(
                    "{$column}{$row}",
                    $value
                );
            }

            $this->setHyperlinkCell(
                $sheet,
                "R{$row}",
                $item[
                    'user_evidence_url'
                ] ?? null,
                'Buka Bukti User'
            );

            $this->setHyperlinkCell(
                $sheet,
                "S{$row}",
                $item[
                    'user_reference_link'
                ] ?? null,
                'Buka Referensi'
            );

            $this->setHyperlinkCell(
                $sheet,
                "T{$row}",
                $item[
                    'handover_evidence_url'
                ] ?? null,
                'Buka Serah Terima'
            );

            $this->setHyperlinkCell(
                $sheet,
                "U{$row}",
                $item[
                    'return_evidence_url'
                ] ?? null,
                'Buka Pengembalian'
            );

            $this->setHyperlinkCell(
                $sheet,
                "V{$row}",
                $item[
                    'detail_url'
                ] ?? null,
                'Buka Detail'
            );

            $this->styleBodyRow(
                $sheet,
                $row,
                count(
                    $headers
                )
            );

            $row++;
        }

        $this->finishOldStyleTable(
            $sheet,
            $headers,
            $row - 1
        );

        $this->applyBorrowingWidths(
            $sheet
        );
    }

    /*
    |--------------------------------------------------------------------------
    | HEADER TABEL
    |--------------------------------------------------------------------------
    */

    private function writeHeaders(
        Worksheet $sheet,
        array $headers
    ): void {
        foreach (
            $headers as
            $index =>
            $header
        ) {
            $column =
                Coordinate::stringFromColumnIndex(
                    $index +
                    1
                );

            $sheet->setCellValue(
                "{$column}1",
                $header
            );
        }

        $lastColumn =
            Coordinate::stringFromColumnIndex(
                count(
                    $headers
                )
            );

        $this->styleHeader(
            $sheet,
            "A1:{$lastColumn}1"
        );

        $sheet
            ->getRowDimension(
                1
            )
            ->setRowHeight(
                28
            );

        $sheet
            ->freezePane(
                'A2'
            );

        $sheet
            ->setAutoFilter(
                "A1:{$lastColumn}1"
            );
    }

    private function styleHeader(
        Worksheet $sheet,
        string $range
    ): void {
        $style =
            $sheet->getStyle(
                $range
            );

        $style
            ->getFill()
            ->setFillType(
                Fill::FILL_SOLID
            )
            ->getStartColor()
            ->setARGB(
                self::COLOR_HEADER
            );

        $style
            ->getFont()
            ->setBold(
                true
            )
            ->setSize(
                10
            )
            ->getColor()
            ->setARGB(
                self::COLOR_WHITE
            );

        $style
            ->getAlignment()
            ->setHorizontal(
                Alignment::HORIZONTAL_CENTER
            )
            ->setVertical(
                Alignment::VERTICAL_CENTER
            )
            ->setWrapText(
                true
            );

        $this->applyBorders(
            $sheet,
            $range
        );
    }

    /*
    |--------------------------------------------------------------------------
    | BODY TABEL
    |--------------------------------------------------------------------------
    */

    private function styleBodyRow(
        Worksheet $sheet,
        int $row,
        int $columnCount
    ): void {
        $lastColumn =
            Coordinate::stringFromColumnIndex(
                $columnCount
            );

        $range =
            "A{$row}:{$lastColumn}{$row}";

        if (
            $row % 2 ===
            0
        ) {
            $sheet
                ->getStyle(
                    $range
                )
                ->getFill()
                ->setFillType(
                    Fill::FILL_SOLID
                )
                ->getStartColor()
                ->setARGB(
                    self::COLOR_ROW_ALT
                );
        }

        $sheet
            ->getStyle(
                $range
            )
            ->getFont()
            ->setSize(
                11
            )
            ->getColor()
            ->setARGB(
                self::COLOR_BLACK
            );

        $sheet
            ->getStyle(
                $range
            )
            ->getAlignment()
            ->setVertical(
                Alignment::VERTICAL_TOP
            )
            ->setWrapText(
                true
            );

        $this->applyBorders(
            $sheet,
            $range
        );
    }

    private function finishOldStyleTable(
        Worksheet $sheet,
        array $headers,
        int $lastRow
    ): void {
        $lastColumn =
            Coordinate::stringFromColumnIndex(
                count(
                    $headers
                )
            );

        if (
            $lastRow <
            1
        ) {
            $lastRow =
                1;
        }

        $this->applyBorders(
            $sheet,
            "A1:{$lastColumn}{$lastRow}"
        );

        if (
            $lastRow >=
            2
        ) {
            $sheet
                ->getStyle(
                    "A2:{$lastColumn}{$lastRow}"
                )
                ->getAlignment()
                ->setVertical(
                    Alignment::VERTICAL_TOP
                )
                ->setWrapText(
                    true
                );
        }
    }

    /*
    |--------------------------------------------------------------------------
    | SECTION RINGKASAN
    |--------------------------------------------------------------------------
    */

    private function setSectionHeader(
        Worksheet $sheet,
        int $row,
        string $title,
        string $lastColumn
    ): void {
        $sheet->mergeCells(
            "A{$row}:{$lastColumn}{$row}"
        );

        $sheet->setCellValue(
            "A{$row}",
            $title
        );

        $sheet
            ->getStyle(
                "A{$row}:{$lastColumn}{$row}"
            )
            ->getFill()
            ->setFillType(
                Fill::FILL_SOLID
            )
            ->getStartColor()
            ->setARGB(
                self::COLOR_SECTION
            );

        $sheet
            ->getStyle(
                "A{$row}:{$lastColumn}{$row}"
            )
            ->getFont()
            ->setBold(
                true
            )
            ->getColor()
            ->setARGB(
                self::COLOR_SECTION_TEXT
            );

        $sheet
            ->getStyle(
                "A{$row}:{$lastColumn}{$row}"
            )
            ->getAlignment()
            ->setVertical(
                Alignment::VERTICAL_CENTER
            );
    }

    /*
    |--------------------------------------------------------------------------
    | BORDER
    |--------------------------------------------------------------------------
    */

    private function applyBorders(
        Worksheet $sheet,
        string $range
    ): void {
        $sheet
            ->getStyle(
                $range
            )
            ->getBorders()
            ->getAllBorders()
            ->setBorderStyle(
                Border::BORDER_THIN
            )
            ->getColor()
            ->setARGB(
                self::COLOR_BORDER
            );
    }

    /*
    |--------------------------------------------------------------------------
    | HYPERLINK
    |--------------------------------------------------------------------------
    */

    private function setHyperlinkCell(
        Worksheet $sheet,
        string $cell,
        mixed $url,
        string $label
    ): void {
        $normalizedUrl =
            $this->normalizeUrl(
                $url
            );

        if (
            !$normalizedUrl
        ) {
            $sheet->setCellValue(
                $cell,
                '-'
            );

            return;
        }

        $sheet->setCellValue(
            $cell,
            $label
        );

        $sheet
            ->getCell(
                $cell
            )
            ->getHyperlink()
            ->setUrl(
                $normalizedUrl
            );

        $sheet
            ->getStyle(
                $cell
            )
            ->getFont()
            ->getColor()
            ->setARGB(
                self::COLOR_LINK
            );

        $sheet
            ->getStyle(
                $cell
            )
            ->getFont()
            ->setUnderline(
                true
            );
    }

    private function normalizeUrl(
        mixed $url
    ): ?string {
        if (
            !$url
        ) {
            return null;
        }

        $url =
            trim(
                (string)
                $url
            );

        if (
            $url ===
            ''
        ) {
            return null;
        }

        if (
            preg_match(
                '/^https?:\/\//i',
                $url
            )
        ) {
            return $url;
        }

        return 'https://' .
            ltrim(
                $url,
                '/'
            );
    }

    /*
    |--------------------------------------------------------------------------
    | LEBAR KOLOM SEMUA LAYANAN
    |--------------------------------------------------------------------------
    */

    private function applyAllServicesWidths(
        Worksheet $sheet
    ): void {
        $widths = [
            'A' => 6,
            'B' => 26,
            'C' => 22,
            'D' => 24,
            'E' => 28,
            'F' => 24,
            'G' => 32,

            'H' => 24,
            'I' => 20,
            'J' => 26,

            'K' => 20,
            'L' => 18,

            'M' => 14,
            'N' => 21,
            'O' => 30,
            'P' => 65,

            'Q' => 20,
            'R' => 20,
            'S' => 20,

            'T' => 30,
            'U' => 30,
            'V' => 30,

            'W' => 22,
            'X' => 22,

            'Y' => 22,
            'Z' => 22,

            'AA' => 22,
            'AB' => 22,

            'AC' => 20,
        ];

        $this->applyWidths(
            $sheet,
            $widths
        );
    }

    /*
    |--------------------------------------------------------------------------
    | LEBAR KOLOM MERCHANDISE
    |--------------------------------------------------------------------------
    */

    private function applyMerchandiseWidths(
        Worksheet $sheet
    ): void {
        $widths = [
            'A' => 6,
            'B' => 27,
            'C' => 24,
            'D' => 28,

            'E' => 28,
            'F' => 20,

            'G' => 24,
            'H' => 20,
            'I' => 26,

            'J' => 24,
            'K' => 22,
            'L' => 22,

            'M' => 36,
            'N' => 14,

            'O' => 20,
            'P' => 18,

            'Q' => 14,
            'R' => 22,
            'S' => 24,
            'T' => 32,
            'U' => 68,

            'V' => 20,
            'W' => 20,
            'X' => 20,

            'Y' => 30,
            'Z' => 32,
            'AA' => 32,

            'AB' => 22,
            'AC' => 22,
            'AD' => 22,
            'AE' => 20,
        ];

        $this->applyWidths(
            $sheet,
            $widths
        );
    }

    /*
    |--------------------------------------------------------------------------
    | LEBAR KOLOM LAYANAN HUMAS
    |--------------------------------------------------------------------------
    */

    private function applyHumasWidths(
        Worksheet $sheet
    ): void {
        $widths = [
            'A' => 6,
            'B' => 27,

            'C' => 24,
            'D' => 28,

            'E' => 24,
            'F' => 22,

            'G' => 45,

            /*
             * Lebih lebar karena
             * "Request Design Instagram"
             * dan
             * "Publikasi Media Massa".
             */
            'H' => 30,

            'I' => 24,

            'J' => 22,
            'K' => 20,

            'L' => 18,

            'M' => 20,
            'N' => 20,
            'O' => 20,

            'P' => 30,
            'Q' => 30,

            'R' => 26,
            'S' => 22,

            'T' => 22,
            'U' => 22,
            'V' => 35,

            'W' => 20,
        ];

        $this->applyWidths(
            $sheet,
            $widths
        );
    }

    /*
    |--------------------------------------------------------------------------
    | LEBAR KOLOM PEMINJAMAN
    |--------------------------------------------------------------------------
    */

    private function applyBorrowingWidths(
        Worksheet $sheet
    ): void {
        $widths = [
            'A' => 6,
            'B' => 28,

            'C' => 24,
            'D' => 28,

            'E' => 40,

            'F' => 20,
            'G' => 20,

            'H' => 38,
            'I' => 15,

            'J' => 20,
            'K' => 18,

            'L' => 20,
            'M' => 20,

            'N' => 20,
            'O' => 20,

            'P' => 30,
            'Q' => 30,

            'R' => 20,
            'S' => 20,

            'T' => 24,
            'U' => 24,

            'V' => 20,
        ];

        $this->applyWidths(
            $sheet,
            $widths
        );
    }

    private function applyWidths(
        Worksheet $sheet,
        array $widths
    ): void {
        foreach (
            $widths as
            $column =>
            $width
        ) {
            $sheet
                ->getColumnDimension(
                    $column
                )
                ->setWidth(
                    $width
                );
        }
    }

    /*
    |--------------------------------------------------------------------------
    | LABEL LAYANAN
    |--------------------------------------------------------------------------
    */

    private function serviceLabel(
        ?string $service
    ): string {
        return match (
            $service
        ) {
            'merchandise' =>
                'Merchandise',

            'humas' =>
                'Layanan Humas',

            'borrowing' =>
                'Peminjaman SEKPiM',

            'asset_request' => 'Request Kop, Amplop & Map',
            'schedule_request' => 'Pengajuan Jadwal Direktorat',
            'agenda' => 'Agenda Direktorat',

            'all',
            null,
            '' =>
                'Semua Layanan',

            default =>
                ucfirst(
                    (string)
                    $service
                ),
        };
    }

    /*
    |--------------------------------------------------------------------------
    | LABEL STATUS
    |--------------------------------------------------------------------------
    */

    private function statusLabel(
        ?string $status
    ): string {
        return match (
            $status
        ) {
            'pending' =>
                'Menunggu',

            'revision' =>
                'Perlu Revisi',

            'approved' =>
                'Disetujui',

            'rejected' =>
                'Ditolak',

            'completed' =>
                'Selesai',

            'borrowed' =>
                'Sedang Dipinjam',

            'returned' =>
                'Dikembalikan',

            'all',
            null,
            '' =>
                'Semua Status',

            default =>
                ucfirst(
                    (string)
                    $status
                ),
        };
    }

    /*
    |--------------------------------------------------------------------------
    | FORMAT PERIODE
    |--------------------------------------------------------------------------
    */

    private function formatPeriod(
        mixed $startDate,
        mixed $endDate
    ): string {
        if (
            !$startDate ||
            !$endDate
        ) {
            return '-';
        }

        try {
            return Carbon::parse(
                $startDate
            )->format(
                'd-m-Y'
            ) .
                ' s.d. ' .
                Carbon::parse(
                    $endDate
                )->format(
                    'd-m-Y'
                );
        } catch (
            \Throwable
        ) {
            return '-';
        }
    }

    /*
    |--------------------------------------------------------------------------
    | FORMAT TANGGAL
    |--------------------------------------------------------------------------
    */

    private function formatDate(
        mixed $value
    ): string {
        if (
            !$value
        ) {
            return '-';
        }

        try {
            return Carbon::parse(
                $value
            )->format(
                'd-m-Y'
            );
        } catch (
            \Throwable
        ) {
            return '-';
        }
    }

    private function formatDateTime(
        mixed $value
    ): string {
        if (
            !$value
        ) {
            return '-';
        }

        try {
            return Carbon::parse(
                $value
            )->format(
                'd-m-Y H:i'
            );
        } catch (
            \Throwable
        ) {
            return '-';
        }
    }

    /** Tabel tambahan, tanpa mengubah format lima sheet lama. */
    private function addIntegratedTable(
        Spreadsheet $book, string $name, array $headers, array $rows
    ): void {
        $sheet = $book->createSheet();
        $sheet->setTitle($name);
        $this->writeHeaders($sheet, $headers);
        $row = 2;
        foreach ($rows as $values) {
            foreach (array_values($values) as $i => $value) {
                $column = Coordinate::stringFromColumnIndex($i + 1);
                if (is_numeric($value) && !is_string($value)) {
                    $sheet->setCellValue("{$column}{$row}", $value);
                } else {
                    $sheet->setCellValueExplicit(
                        "{$column}{$row}",
                        (string) ($value ?? ''),
                        \PhpOffice\PhpSpreadsheet\Cell\DataType::TYPE_STRING
                    );
                }
            }
            $this->styleBodyRow($sheet, $row, count($headers));
            $row++;
        }
        $this->finishOldStyleTable($sheet, $headers, $row - 1);
        foreach ($headers as $i => $header) {
            $column = Coordinate::stringFromColumnIndex($i + 1);
            $sheet->getColumnDimension($column)->setWidth(
                in_array($header, ['Judul', 'Catatan', 'Keputusan', 'Tindak Lanjut'], true)
                    ? 44 : 23
            );
        }
    }

    private function appendIntegratedSheets(
        Spreadsheet $book, Collection $requests, array $filters, array $report
    ): void {
        $asset = $requests->where('service', 'asset_request')->values();
        $this->addIntegratedTable($book, 'Request Kop, Amplop & Map', [
            'No', 'Kode', 'Pemohon', 'Keperluan', 'Tanggal Pengajuan',
            'Status', 'Jumlah Barang', 'Daftar Barang', 'Tanggal Serah Terima'
        ], $asset->map(fn ($item, $i) => [
            $i + 1, $item['code'] ?? '-', $item['requester'] ?? '-',
            $item['title'] ?? '-', $item['submitted_at'] ?? '-',
            $item['status'] ?? '-', $item['total_quantity'] ?? 0,
            $item['items_text'] ?? '-', $item['completed_at'] ?? '-',
        ])->all());

        $schedule = $requests->where('service', 'schedule_request')->values();
        $this->addIntegratedTable($book, 'Pengajuan Jadwal', [
            'No',
            'Kode',
            'Judul',
            'Pemohon',
            'Unit Pemohon',
            'PIC',
            'Direktorat',
            'Tanggal Mulai',
            'Tanggal Selesai',
            'Jam Mulai',
            'Jam Selesai',
            'Kategori',
            'Lokasi',
            'Deskripsi',
            'Visibilitas',
            'Tanggal Pengajuan',
            'Status',
            'ID Agenda Disetujui'
        ], $schedule->map(fn ($item, $i) => [
            $i + 1,
            $item['code'] ?? '-',
            $item['title'] ?? '-',
            $item['requester'] ?? '-',
            $item['unit'] ?? '-',
            $item['pic_name'] ?? '-',
            $item['directorate'] ?? '-',
            $item['event_date'] ?? '-',
            $item['event_end_date'] ?? $item['event_date'] ?? '-',
            !empty($item['all_day'])
                ? 'Sepanjang Hari'
                : ($item['start_time'] ?? '-'),
            $item['end_time'] ?? '-',
            $item['agenda_type'] ?? '-',
            $item['location'] ?? '-',
            $item['description'] ?? '-',
            !empty($item['is_public']) ? 'Publik' : 'Internal',
            $item['submitted_at'] ?? '-',
            $item['status'] ?? '-',
            $item['approved_schedule_id'] ?? '-',
        ])->all());

        $meetings = collect($report['meeting_records'] ?? []);
        if ($meetings->isNotEmpty()) {
            $this->addIntegratedTable($book, 'Realisasi Rapat', [
                'Tanggal', 'Direktorat', 'Judul', 'Status', 'Jumlah Peserta',
                'Catatan', 'Keputusan', 'Tindak Lanjut', 'PIC', 'Tenggat'
            ], $meetings->map(fn ($item) => [
                $item->meeting_date ?? '-', $item->directorate ?? '-',
                $item->title ?? '-', $item->realization_status ?? '-',
                $item->participants_count ?? 0, $item->notes ?? '-',
                $item->decisions ?? '-', $item->follow_up ?? '-',
                $item->follow_up_pic ?? '-', $item->follow_up_due_date ?? '-',
            ])->all());
        }

        $unitRows = collect(
            $report['unit_analysis']['rows'] ?? []
        );

        $this->addIntegratedTable(
            $book,
            'Rekap per Unit',
            [
                'ID Unit',
                'Unit / Program Studi',
                'Merchandise',
                'HUMAS',
                'Peminjaman SEKPiM',
                'Request Kop, Amplop & Map',
                'Jadwal Direktorat',
                'Total Pengajuan',
                'Menunggu',
                'Revisi',
                'Disetujui',
                'Ditolak',
                'Dipinjam',
                'Dikembalikan',
                'Selesai',
            ],
            $unitRows->map(fn ($item) => [
                $item['unit_id'] ?? '-',
                $item['name'],
                $item['merchandise'] ?? 0,
                $item['humas'] ?? 0,
                $item['borrowing'] ?? 0,
                $item['asset_request'] ?? 0,
                $item['schedule_request'] ?? 0,
                $item['total'] ?? 0,
                $item['pending'] ?? 0,
                $item['revision'] ?? 0,
                $item['approved'] ?? 0,
                $item['rejected'] ?? 0,
                $item['borrowed'] ?? 0,
                $item['returned'] ?? 0,
                $item['completed'] ?? 0,
            ])->all()
        );

        $book
            ->getSheetByName('Rekap per Unit')
            ->getColumnDimension('B')
            ->setWidth(45);

        /*
        |--------------------------------------------------------------------------
        | EXPORT TREN PENGAJUAN PER UNIT
        |--------------------------------------------------------------------------
        */

        $unitTrend = $report['unit_trend'] ?? [];

        $trendUnits = collect(
            $unitTrend['units'] ?? []
        )->values();

        $trendHeaders = [
            'Periode',
            'Total Pengajuan',
        ];

        foreach ($trendUnits as $unit) {

            $trendHeaders[] =
                $unit['name'] .
                (
                    $unit['unit_id']
                        ? ' (ID ' . $unit['unit_id'] . ')'
                        : ''
                );

        }

        $trendSheets = [

            'monthly' => 'Tren Unit Bulanan',

        ];

        foreach ($trendSheets as $key => $sheetName) {

            $points = $unitTrend[$key] ?? null;

            if (!is_array($points)) {
                continue;
            }

            $rows = collect($points)
                ->map(function ($point) use ($trendUnits) {

                    $row = [

                        $point['period'],

                        $point['total'] ?? 0,

                    ];

                    foreach ($trendUnits as $unit) {

                        $row[] = (int) (
                            $point[$unit['data_key']] ?? 0
                        );

                    }

                    return $row;

                })
                ->all();

            $this->addIntegratedTable(
                $book,
                $sheetName,
                $trendHeaders,
                $rows
            );

        }

        $yoy = collect($report['year_on_year']['items'] ?? []);
        $this->addIntegratedTable($book, 'Year on Year', [
            'Jenis Layanan', 'Tahun Sebelumnya', 'Tahun Ini',
            'Selisih', 'Pertumbuhan (%)'
        ], $yoy->map(fn ($item) => [
            $item['label'], $item['previous'], $item['current'],
            $item['difference'], $item['growth_percent'] ?? 'N/A',
        ])->all());

        $this->applyDashboardFormulas($book, $requests, $filters, $report);

        // Catatan realisasi rapat hanya ditambahkan bila tabel telah tersedia.
        // Bagian ini tidak menarik isi notulensi tanpa hak akses terpisah.
    }

    private function durationFormula(string $cell): string
    {
        $parts = [];
        foreach ([
            ["INT($cell/28800)", 'hari kerja'],
            ["INT(MOD($cell,28800)/3600)", 'jam'],
            ["INT(MOD($cell,3600)/60)", 'menit'],
            ["MOD($cell,60)", 'detik'],
        ] as [$number, $unit]) {
            $parts[] = "IF($number>0,$number&\" $unit \",\"\")";
        }
        $text = implode('&', $parts);
        return "=IF(ISNUMBER($cell),IF($cell=0,\"0 menit\",TRIM($text)),\"-\")";
    }

    private function hiddenColumns(Worksheet $sheet, array $labels): void
    {
        foreach ($labels as $column => $label) {
            $sheet->setCellValue($column . '1', $label);
            $sheet->getColumnDimension($column)->setVisible(false);
        }
    }

    private function applySlaFormulas(Spreadsheet $book, array $tables): void
    {
        $detail = $book->getSheetByName('Detail SLA');
        $summary = $book->getSheetByName('Ringkasan SLA');
        $visibleCount = count($tables[1]['headers']);

        $keys = [
            'approval', 'service', 'approval_period', 'service_period',
            'group', 'approval_target', 'service_target',
            'service_applicable', 'late_period',
        ];

        $columns = [];

        foreach ($keys as $index => $key) {
            $column = Coordinate::stringFromColumnIndex(
                $visibleCount + $index + 1
            );

            $columns[$key] = $column;
            $this->hiddenColumns($detail, [$column => $key]);
        }

        $this->hiddenColumns($summary, [
            'F' => 'Rata-rata approval (detik)',
            'G' => 'Rata-rata pelayanan (detik)',
            'H' => 'ID kelompok laporan',
        ]);

        foreach ($tables[1]['metrics'] as $index => $metrics) {
            $row = $index + 2;

            foreach (array_slice($keys, 0, 8) as $i => $key) {
                if (($metrics[$i] ?? null) !== null) {
                    $detail->setCellValue(
                        $columns[$key] . $row,
                        $metrics[$i]
                    );
                }
            }

            $approval = $columns['approval'] . $row;
            $service = $columns['service'] . $row;
            $approvalTarget = $columns['approval_target'] . $row;
            $serviceTarget = $columns['service_target'] . $row;
            $applicable = $columns['service_applicable'] . $row;

            $appLate =
                "AND(ISNUMBER($approval),ISNUMBER($approvalTarget),$approval>$approvalTarget)";

            $svcLate =
                "AND($applicable=1,ISNUMBER($service),ISNUMBER($serviceTarget),$service>$serviceTarget)";

            $valid =
                "AND(ISNUMBER($approval),ISNUMBER($approvalTarget),OR($applicable=0,AND(ISNUMBER($service),ISNUMBER($serviceTarget))))";

            $detail->setCellValue(
                "L$row",
                "=IF(OR($appLate,$svcLate),\"Ya\",IF($valid,\"Tidak\",\"\"))"
            );

            $detail->setCellValue(
                $columns['late_period'] . $row,
                "=IF(OR(AND({$columns['approval_period']}$row=1,$appLate),AND({$columns['service_period']}$row=1,$svcLate)),1,0)"
            );

            $detail->setCellValue(
                "G$row",
                $this->durationFormula($approval)
            );

            $detail->setCellValue(
                "J$row",
                $this->durationFormula($service)
            );
        }

        $last = max(2, count($tables[1]['metrics']) + 1);

        $range = static fn ($column) =>
            "'Detail SLA'!{$column}2:{$column}{$last}";

        foreach ($tables[0]['groups'] as $index => $group) {
            $row = $index + 2;

            $summary->setCellValue("H$row", $group);

            $summary->setCellValue(
                "B$row",
                "=COUNTIF({$range($columns['group'])},H$row)"
            );

            $summary->setCellValue(
                "E$row",
                "=COUNTIFS({$range($columns['group'])},H$row,{$range($columns['late_period'])},1)"
            );

            foreach ([
                ['C', 'F', 'approval', 'approval_period'],
                ['D', 'G', 'service', 'service_period'],
            ] as [$visible, $helper, $seconds, $flag]) {
                $summary->setCellValue(
                    "$helper$row",
                    "=IFERROR(ROUND(AVERAGEIFS({$range($columns[$seconds])},{$range($columns['group'])},H$row,{$range($columns[$flag])},1),0),\"\")"
                );

                $summary->setCellValue(
                    "$visible$row",
                    $this->durationFormula("$helper$row")
                );
            }
        }

        foreach (['C', 'D', 'E'] as $column) {
            $summary->getColumnDimension($column)->setWidth(38);
        }

        foreach (range(7, $visibleCount) as $index) {
            $detail->getColumnDimension(
                Coordinate::stringFromColumnIndex($index)
            )->setVisible(true)->setWidth(36);
        }

        $lastColumn = Coordinate::stringFromColumnIndex($visibleCount);

        $detail->getStyle("A2:{$lastColumn}{$last}")
            ->getAlignment()
            ->setWrapText(true);
    }
    private function applyDashboardFormulas(
        Spreadsheet $book, Collection $requests, array $filters, array $report
    ): void {
        $all = $book->getSheetByName('Semua Layanan');
        $summary = $book->getSheetByName('Ringkasan');
        $this->hiddenColumns($all, [
            'AD'=>'ID unit', 'AE'=>'Kode layanan', 'AF'=>'Bulan dalam periode',
            'AG'=>'Ada lampiran user', 'AH'=>'Ada bukti admin',
        ]);
        $from = Carbon::parse($filters['start_date'] ?? now()->subDays(29))->startOfDay();
        $to = Carbon::parse($filters['end_date'] ?? now())->endOfDay();
        foreach ($requests->values() as $index => $item) {
            $r = $index + 2;
            $id = (int) ($item['unit_id'] ?? 0);
            $all->setCellValue("AD$r", $id > 0 ? $id : '-');
            $all->setCellValue("AE$r", $item['service']);
            if (!empty($item['submitted_at'])) {
                try {
                    $date = Carbon::parse($item['submitted_at'])->setTimezone($from->getTimezone());
                } catch (\Exception) {
                    $date = null;
                }
                if ($date && $date->betweenIncluded($from, $to)) {
                    $all->setCellValue("AF$r", 'm:' . $date->format('Y-m'));
                }
            }
            $all->setCellValue("AG$r", "=IF(COUNTIF(W$r:X$r,\"Buka*\")>0,1,0)");
            $all->setCellValue("AH$r", "=IF(COUNTIF(Y$r:AB$r,\"Buka*\")>0,1,0)");
        }
        $last = max(2, $requests->count() + 1);
        $range = static fn ($col) => "'Semua Layanan'!{$col}2:{$col}{$last}";
        $services = ['merchandise','humas','borrowing','asset_request','schedule_request'];
        $statuses = ['pending','revision','approved','rejected','borrowed','returned','completed'];
        foreach ($statuses as $i => $status) {
            $r = 9 + $i;
            $summary->setCellValue("B$r", "=COUNTIF({$range('L')},A$r)");
        }
        $summary->setCellValue('B8', "=COUNT({$range('A')})");
        $summary->setCellValue('B16', '=SUM(B14:B15)');
        $summary->setCellValue('B17', "=SUM({$range('M')})");
        $summary->setCellValue('B20', '=IFERROR(B12/B8,0)');
        $summary->setCellValue('B21', '=IFERROR(B10/B8,0)');
        $summary->getStyle('B20:B21')->getNumberFormat()->setFormatCode('0.00%');
        $summary->setCellValue('B22', "=SUM({$range('AG')})");
        $summary->setCellValue('B23', "=SUM({$range('AH')})");
        foreach ($services as $i => $key) {
            $summary->setCellValue('B' . (27 + $i), "=COUNTIF({$range('AE')},\"$key\")");
        }

        $unitSheet = $book->getSheetByName('Rekap per Unit');
        foreach (array_values($report['unit_analysis']['rows'] ?? []) as $i => $unit) {
            $r = $i + 2;
            if (str_starts_with($unit['key'], 'id:')) {
                $unitSheet->setCellValue("A$r", (int) substr($unit['key'], 3));
            }
            $criteria = "{$range('AD')},A$r";
            foreach ($services as $j => $key) {
                $col = Coordinate::stringFromColumnIndex(3 + $j);
                $unitSheet->setCellValue("$col$r", "=COUNTIFS($criteria,{$range('AE')},\"$key\")");
            }
            $unitSheet->setCellValue("H$r", "=COUNTIF($criteria)");
            foreach ($statuses as $j => $key) {
                $col = Coordinate::stringFromColumnIndex(9 + $j);
                $label = $this->statusLabel($key);
                $unitSheet->setCellValue("$col$r", "=COUNTIFS($criteria,{$range('L')},\"$label\")");
            }
        }

        $trend = $book->getSheetByName('Tren Unit Bulanan');
        $units = array_values($report['unit_trend']['units'] ?? []);
        foreach (array_values($report['unit_trend']['monthly'] ?? []) as $i => $point) {
            $r = $i + 2;
            foreach ($units as $j => $unit) {
                $col = Coordinate::stringFromColumnIndex(3 + $j);
                $id = str_starts_with($unit['key'], 'id:') ? (int) substr($unit['key'], 3) : '"-"';
                $trend->setCellValue("$col$r", "=COUNTIFS({$range('AF')},\"m:\"&A$r,{$range('AD')},$id)");
            }
            $end = Coordinate::stringFromColumnIndex(max(3, 2 + count($units)));
            $trend->setCellValue("B$r", "=SUM(C$r:$end$r)");
        }

        $yoy = $book->getSheetByName('Year on Year');
        foreach (array_values($report['year_on_year']['items'] ?? []) as $i => $item) {
            $r = $i + 2;
            $key = $item['service'];
            if (in_array($key, $services, true)) {
                $yoy->setCellValue("C$r", "=COUNTIF({$range('AE')},\"$key\")");
            } else {
                // Agenda details are exported in the calendar workbook.
                $yoy->setCellValue("C$r", (int) $item['current']);
            }
            $yoy->setCellValue("D$r", "=C$r-B$r");
            $yoy->setCellValue("E$r", "=IF(B$r=0,\"N/A\",D$r/B$r)");
            $yoy->getStyle("E$r")->getNumberFormat()->setFormatCode('0.00%');
        }
    }
}
