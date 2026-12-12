<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CalendarActivityPrivacy;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Carbon\Carbon;

class CalendarActivityPrivacyController extends Controller
{
    public function show(
        Request $request,
        string $type,
        int $id,
        CalendarActivityPrivacy $privacy
    ) {
        abort_unless(
            $privacy->canManage($request->user(), $type),
            403
        );

        $row = $privacy->find($type, $id);

        abort_unless(
            $privacy->calendarTicketReadable(
                $type,
                $row,
                $request->user()
            ),
            404
        );

        return response()->json([
            'data' => $privacy->meta(
                $type,
                $row,
                $request->user()
            ) + [
                'title' => $privacy->title($type, $row),
                'detail_url' => $privacy->detailUrl($type, $row),
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(
        Request $request,
        string $type,
        int $id,
        CalendarActivityPrivacy $privacy
    ) {
        abort_unless(
            $privacy->canManage($request->user(), $type),
            403
        );

        $data = $request->validate([
            'public_mode' => [
                'required',
                Rule::in(['off', 'login', 'all']),
            ],
            'private_enabled' => ['required', 'boolean'],
            'version' => ['required', 'string', 'size:64'],
        ]);

        $row = $privacy->find($type, $id);

        abort_unless(
            $privacy->calendarTicketReadable(
                $type,
                $row,
                $request->user()
            ),
            404
        );

        $privacy->save(
            $type,
            $row,
            $request->user(),
            $data['public_mode'],
            (bool) $data['private_enabled'],
            $data['version']
        );

        return $this->show($request, $type, $id, $privacy);
    }

    public function index(
        Request $request,
        CalendarActivityPrivacy $privacy
    ) {
        abort_unless(
            $privacy->canManageAny($request->user()),
            403
        );

        $data = $request->validate([
            'start' => ['nullable', 'date_format:Y-m-d'],
            'end' => ['nullable', 'date_format:Y-m-d'],
            'page' => ['nullable', 'integer', 'min:1'],
            'search' => ['nullable', 'string', 'max:100'],
        ]);

        $start = $data['start']
            ?? now()->startOfYear()->toDateString();

        $end = $data['end']
            ?? now()->endOfYear()->toDateString();

        abort_if(
            $end < $start ||
            Carbon::parse($start)->diffInDays(
                Carbon::parse($end)
            ) > 370,
            422
        );

        $rows = collect();

        foreach (
            array_keys(CalendarActivityPrivacy::TYPES)
            as $type
        ) {
            if (!$privacy->canManage($request->user(), $type)) {
                continue;
            }

            foreach (
                $privacy->scopeCalendarOwnership($privacy->dated($type, $start, $end), $type, $request->user())->get()
                as $row
            ) {
                $title = $privacy->title($type, $row);

                if (
                    !empty($data['search']) &&
                    !str_contains(
                        mb_strtolower($title),
                        mb_strtolower($data['search'])
                    )
                ) {
                    continue;
                }

                $date = $row->event_date
                    ?? $row->pickup_date
                    ?? $row->borrow_date;

                $rows->push(
                    $privacy->meta(
                        $type,
                        $row,
                        $request->user()
                    ) + [
                        'title' => $title,
                        'date' => $date
                            ? Carbon::parse($date)->toDateString()
                            : null,
                        'detail_url' => $privacy->detailUrl(
                            $type,
                            $row
                        ),
                    ]
                );
            }
        }

        $page = $data['page'] ?? 1;
        $rows = $rows->sortByDesc('date')->values();

        return response()->json([
            'data' => [
                'items' => $rows->slice(
                    ($page - 1) * 5,
                    5
                )->values(),
                'page' => $page,
                'total' => $rows->count(),
                'last_page' => max(
                    1,
                    (int) ceil($rows->count() / 5)
                ),
            ],
        ])->header('Cache-Control', 'private, no-store');
    }
}
