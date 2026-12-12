<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CalendarContent;
use App\Models\EventSchedule;
use App\Services\CalendarSpan;
use Illuminate\Http\Request;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class CalendarExportController extends Controller
{
    public function download(Request $request)
    {
        $actor = $request->user();
        $agendaAccess = $actor?->hasPermission('schedule.export');
        $contentAccess = $actor?->hasPermission('schedule.content.export') &&
            $actor?->hasPermission('schedule.content.view');
        abort_unless($agendaAccess || $contentAccess, 403);
        $dates = $request->validate([
            'start' => ['required','date_format:Y-m-d'],
            'end' => ['required','date_format:Y-m-d','after_or_equal:start'],
        ]);
        $book = new Spreadsheet();
        $book->removeSheetByIndex(0);
        $file = null;
        try {
            if ($agendaAccess) {
                $query = CalendarSpan::filter(\App\Services\CalendarVisibility::apply(EventSchedule::query(), $actor), $dates['start'], $dates['end']);
                $internal = $actor !== null;
                if (!$internal) $query->where('is_public', true);
                $rows = $query->orderBy('event_date')->orderBy('id')->get();
                foreach (['Agenda Direktorat'=>false,'Agenda Lainnya'=>true] as $name=>$other) {
                    $items = $rows->filter(fn ($r) => ($r->directorate === 'lainnya') === $other);
                    $this->sheet($book, $name, [
                        'Judul','Direktorat','Tanggal Mulai','Tanggal Selesai','Jam Mulai','Jam Selesai',
                        'Penyelenggara','PIC','Lokasi','Kategori','Deskripsi','Visibilitas',
                        ...($other ? ['Link Evidence'] : []),
                    ], $items->map(fn ($r) => [
                        $r->title,$r->directorate,$r->event_date->format('Y-m-d'),
                        ($r->event_end_date ?? $r->event_date)->format('Y-m-d'),
                        $r->all_day ? 'Sepanjang Hari' : $r->start_time,
                        $r->all_day ? '-' : $r->end_time,
                        $internal ? $r->requester_unit : '-', $internal ? $r->pic_name : '-',
                        $r->location,$r->agenda_type,$r->description,$r->is_public ? 'Publik' : 'Privat',
                        ...($other ? [$r->evidence_link] : []),
                    ])->values()->all());
                }
                $groups = $rows->pluck('directorate')->unique()->values();
                $summary = $this->sheet($book, 'Rekap per Direktorat',
                    ['Direktorat','Jumlah Agenda'], $groups->map(fn ($key) => [$key,0])->all());
                foreach ($groups as $index=>$key) {
                    $r = $index + 2;
                    $parts = [];
                    foreach (['Agenda Direktorat','Agenda Lainnya'] as $name) {
                        $last = max(2, $book->getSheetByName($name)->getHighestDataRow());
                        $parts[] = "COUNTIF('$name'!B2:B$last,A$r)";
                    }
                    $summary->setCellValue("B$r", '=' . implode('+', $parts));
                }
            }
            if ($agendaAccess) {
                $calendarRows = app(\App\Services\CalendarAudienceEvents::class)
                    ->events($actor, $dates['start'], $dates['end'], false);

                foreach ([
                    'humas' => 'Liputan HUMAS',
                    'merchandise' => 'Merchandise',
                    'borrowing' => 'Peminjaman SEKPiM',
                    'asset_request' => 'Request Kop, Amplop & Map',
                    'pending_schedule' => 'Pengajuan Jadwal Direktorat',
                ] as $source => $label) {
                    $items = $calendarRows->where(
                        'extendedProps.source_type',
                        $source
                    );

                    $this->sheet(
                        $book,
                        $label,
                        ['Kegiatan', 'Tanggal Mulai', 'Tanggal Selesai', 'Status'],
                        $items->map(fn ($event) => [
                            $event['title'],
                            $event['extendedProps']['event_date'],
                            $event['extendedProps']['event_end_date'],
                            $event['extendedProps']['status'],
                        ])->values()->all()
                    );
                }
            }

            if ($contentAccess) {
                $items = CalendarSpan::filter(CalendarContent::query()->tap(fn($q)=>app(\App\Services\CalendarActivityPrivacy::class)->scope($q,'content',$actor)), $dates['start'], $dates['end'])
                    ->orderBy('event_date')->orderBy('id')->get();
                $this->sheet($book, 'Calendar of Content', [
                    'Judul','Tanggal Mulai','Tanggal Selesai','Jam Mulai','Jam Selesai',
                    'Penyelenggara','PIC','Deskripsi','Link Evidence',
                ], $items->map(fn ($r) => [
                    $r->title,$r->event_date->format('Y-m-d'),$r->event_end_date->format('Y-m-d'),
                    $r->all_day ? 'Sepanjang Hari' : $r->start_time,
                    $r->all_day ? '-' : $r->end_time,
                    $r->requester_unit,$r->pic_name,$r->description,$r->evidence_link,
                ])->all());
            }
            $book->setActiveSheetIndex(0);
            $file = tempnam(sys_get_temp_dir(), 'humas_calendar_');
            if ($file === false) throw new \RuntimeException('Gagal menyiapkan export kalender.');
            (new Xlsx($book))->save($file);
            return response()->download($file, "Kalender_{$dates['start']}_sd_{$dates['end']}.xlsx", [
                'Content-Type'=>'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Cache-Control'=>'private, no-store',
            ])->deleteFileAfterSend(true);
        } catch (\Throwable $error) {
            if (is_string($file) && is_file($file)) unlink($file);
            throw $error;
        } finally { $book->disconnectWorksheets(); }
    }
    private function sheet(Spreadsheet $book, string $name, array $headers, array $rows)
    {
        $sheet = $book->createSheet()->setTitle($name);
        foreach (array_merge([$headers], $rows) as $r=>$values) {
            foreach ($values as $c=>$value) {
                $cell = Coordinate::stringFromColumnIndex($c+1) . ($r+1);
                $sheet->setCellValueExplicit($cell, (string)($value ?? '-'), DataType::TYPE_STRING);
            }
        }
        $lastColumn = Coordinate::stringFromColumnIndex(count($headers));
        $lastRow = max(1, count($rows)+1);
        $sheet->getStyle("A1:{$lastColumn}1")->getFont()->setBold(true)->getColor()->setARGB('FFFFFFFF');
        $sheet->getStyle("A1:{$lastColumn}1")->getFill()->setFillType('solid')->getStartColor()->setARGB('FF991B1B');
        $sheet->getStyle("A1:{$lastColumn}{$lastRow}")->getAlignment()->setWrapText(true)->setVertical('top');
        foreach (range(1,count($headers)) as $c) {
            $sheet->getColumnDimension(Coordinate::stringFromColumnIndex($c))->setWidth($c === 1 ? 40 : 25);
        }
        $sheet->freezePane('A2');
        $sheet->setAutoFilter("A1:{$lastColumn}{$lastRow}");
        return $sheet;
    }
}
