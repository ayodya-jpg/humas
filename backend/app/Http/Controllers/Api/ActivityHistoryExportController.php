<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ActivityHistoryService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;

class ActivityHistoryExportController extends Controller
{
    public function download(
        Request $request,
        ActivityHistoryService $history
    ) {
        $validated = $request->validate([
            'search' => [
                'nullable',
                'string',
                'max:200',
            ],
        ]);

        $query = $history->query(
            $request->user(),
            $validated['search'] ?? ''
        );

        /*
         * Protect server memory.
         * Users can narrow results using search.
         */

        abort_if(
            (clone $query)->count() > 50000,
            422,
            'Data melebihi 50.000 aktivitas. Gunakan pencarian untuk mempersempit hasil.'
        );

        $book = new Spreadsheet();

        $file = null;

        try {

            $sheet = $book->getActiveSheet();

            $sheet->setTitle(
                'Riwayat Aktivitas'
            );

            $headers = [
                'No.',
                'Waktu (WIB)',
                'Nama Pelaksana',
                'Username',
                'Role',
                'Layanan',
                'Aktivitas',
                'Kode / Referensi',
            ];

            $sheet->fromArray(
                $headers,
                null,
                'A1'
            );

            $row = 2;

            foreach (
                $query
                    ->orderByDesc('created_at')
                    ->orderByDesc('id')
                    ->cursor() as $item
            ) {

                $values = [
                    $row - 1,

                    Carbon::parse(
                        $item->created_at,
                        config('app.timezone')
                    )->setTimezone(
                        'Asia/Jakarta'
                    )->format(
                        'd-m-Y H:i:s'
                    ),

                    $item->actor_name,

                    $item->actor_username,

                    ActivityHistoryService::ROLES[
                        $item->actor_role
                    ] ?? $item->actor_role,

                    ActivityHistoryService::SERVICES[
                        $item->service
                    ] ?? $item->service,

                    ActivityHistoryService::ACTIONS[
                        $item->action
                    ] ?? $item->action,

                    $item->target_code
                        ?? '-',
                ];

                foreach (
                    $values as $index => $value
                ) {

                    $column =
                        Coordinate::stringFromColumnIndex(
                            $index + 1
                        );

                    /*
                     * Explicit string prevents
                     * spreadsheet formula injection.
                     */

                    $sheet->setCellValueExplicit(
                        $column . $row,
                        (string) $value,
                        DataType::TYPE_STRING
                    );
                }

                $row++;
            }

            $sheet->getStyle('A1:H1')
                ->getFont()
                ->setBold(true);

            $sheet->getStyle('A1:H1')
                ->getFont()
                ->getColor()
                ->setARGB('FFFFFFFF');

            $sheet->getStyle('A1:H1')
                ->getFill()
                ->setFillType('solid')
                ->getStartColor()
                ->setARGB('FFB91C1C');

            $widths = [
                'A' => 7,
                'B' => 23,
                'C' => 33,
                'D' => 22,
                'E' => 18,
                'F' => 28,
                'G' => 36,
                'H' => 35,
            ];

            foreach (
                $widths as $column => $width
            ) {
                $sheet
                    ->getColumnDimension($column)
                    ->setWidth($width);
            }

            $last = max(1, $row - 1);

            $sheet->setAutoFilter(
                "A1:H{$last}"
            );

            $sheet->freezePane('A2');

            $sheet
                ->getStyle("A1:H{$last}")
                ->getAlignment()
                ->setVertical('top')
                ->setWrapText(true);

            $file = tempnam(
                sys_get_temp_dir(),
                'humas_activity_'
            );

            if ($file === false) {
                throw new \RuntimeException(
                    'Gagal menyiapkan file Excel.'
                );
            }

            $writer = new Xlsx($book);

            $writer->save($file);

            return response()->download(
                $file,
                'Riwayat_Aktivitas_' .
                    now()->format('Y-m-d_His') .
                    '.xlsx',
                [
                    'Content-Type' =>
                        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

                    'Cache-Control' =>
                        'private, no-store',

                    'X-Content-Type-Options' =>
                        'nosniff',
                ]
            )->deleteFileAfterSend(true);

        } catch (\Throwable $error) {

            if (
                is_string($file) &&
                is_file($file)
            ) {
                unlink($file);
            }

            throw $error;

        } finally {

            $book->disconnectWorksheets();
        }
    }
}