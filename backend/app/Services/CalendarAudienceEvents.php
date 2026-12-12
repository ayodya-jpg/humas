<?php
namespace App\Services;

use App\Models\{User,EventSchedule,EventScheduleRequest,HumasServiceRequest,Order,BorrowRequest};
use Carbon\Carbon;
use Illuminate\Support\Collection;

class CalendarAudienceEvents
{
    public function __construct(
        private CalendarActivityPrivacy $privacy
    ) {}

    private const COLORS = [
        'directorate'=>'#7F1D1D',
        'other'=>'#D97706',
        'humas'=>'#2563EB',
        'merchandise'=>'#9333EA',
        'borrowing'=>'#047857',
        'asset_request'=>'#0891B2',
        'pending_schedule'=>'#D97706',
    ];

    private function attach(
        array $event,
        string $type,
        $row,
        ?User $actor
    ): array {
        if ($this->privacy->canManage($actor, $type)) {
            $event['extendedProps']['can_manage_privacy'] = true;
            $event['extendedProps']['privacy_type'] = $type;
            $event['extendedProps']['privacy_id'] =
                (int) $row->getKey();
            $event['extendedProps']['calendar_privacy'] =
                $this->privacy->meta($type, $row, $actor);
        }

        return $event;
    }

    private function date(mixed $value): ?string
    {
        return $value
            ? Carbon::parse($value)->toDateString()
            : null;
    }

    public function events(
        ?User $actor,
        string $start,
        string $end,
        bool $official = true
    ): Collection {
        $events = collect();

        if ($official) {
            $rows = CalendarSpan::filter(
                $this->privacy->scope(
                    EventSchedule::query(),
                    'agenda',
                    $actor
                ),
                $start,
                $end
            )->get();

            foreach ($rows as $row) {
                $source = $row->directorate === 'lainnya'
                    ? 'other'
                    : 'directorate';

                $allDay =
                    (bool) $row->all_day ||
                    !$row->start_time ||
                    !$row->end_time;

                $first = $this->date($row->event_date);
                $last = $this->date($row->event_end_date)
                    ?: $first;

                $events->push($this->attach([
                    'id' => 'official-' . $row->id,
                    'title' => $row->title,
                    'start' => $allDay
                        ? $first
                        : $first . 'T' .
                            substr($row->start_time, 0, 8),
                    'end' => $allDay
                        ? Carbon::parse($last)
                            ->addDay()
                            ->toDateString()
                        : $last . 'T' .
                            substr($row->end_time, 0, 8),
                    'allDay' => $allDay,
                    'backgroundColor' =>
                        $row->color ?: self::COLORS[$source],
                    'borderColor' =>
                        $row->color ?: self::COLORS[$source],
                    'textColor' => '#ffffff',
                    'extendedProps' => [
                        'source_type' => $source,
                        'source_id' => (int) $row->id,
                        'record_type' => 'approved_event',
                        'directorate' => $row->directorate,
                        'event_date' => $first,
                        'event_end_date' => $last,
                        'start_time' => $row->start_time,
                        'end_time' => $row->end_time,
                        'all_day' => $allDay,
                        'status' => 'approved',
                        'is_public' => (bool) $row->is_public,
                        'location' => $row->location,
                        'description' => $row->description,
                        'requester_unit' => $actor
                            ? $row->requester_unit
                            : null,
                        'pic_name' => $actor
                            ? $row->pic_name
                            : null,
                        'agenda_type' => $row->agenda_type,
                    ],
                ], 'agenda', $row, $actor));
            }
        }

        $skip = ['rejected', 'cancelled', 'canceled'];

        $humas = HumasServiceRequest::query()
            ->tap(
                fn ($q) => $this->privacy->scope(
                    $q,
                    'humas',
                    $actor
                )
            )
            ->whereDate('event_date', '>=', $start)
            ->whereDate('event_date', '<=', $end)
            ->whereNotIn('status', $skip)
            ->get();

        foreach ($humas as $row) {
            $this->add(
                $events,
                $actor,
                'humas',
                $row,
                $row->event_date,
                $row->event_date,
                'HUMAS: ' . ($row->coverage_type ?: 'Layanan'),
                $start,
                $end,
                [
                    'service_code' => $row->service_code,
                    'requester_unit' => $row->unit_name,
                    'pic_name' => $row->applicant_name,
                    'location' => $row->event_location,
                    'description' => $row->activity_detail,
                    'coverage_type' => $row->coverage_type,
                ]
            );
        }

        $orders = Order::query()
            ->tap(
                fn ($q) => $this->privacy->scope(
                    $q,
                    'merchandise',
                    $actor
                )
            )
            ->whereDate('pickup_date', '>=', $start)
            ->whereDate('pickup_date', '<=', $end)
            ->whereNotIn('status', $skip)
            ->get();

        foreach ($orders as $row) {
            $this->add(
                $events,
                $actor,
                'merchandise',
                $row,
                $row->pickup_date,
                $row->pickup_date,
                'Pengambilan Merchandise',
                $start,
                $end,
                [
                    'service_code' => $row->order_code,
                    'requester_unit' => $row->institution_name,
                    'pic_name' => $row->pic_name,
                    'pic_phone' => $row->pic_phone,
                    'description' => $row->user_note,
                ]
            );
        }

        $borrows = BorrowRequest::query()
            ->where(
                fn ($q) => $q
                    ->where(
                        fn ($b) => $this->privacy->scope(
                            $b,
                            'borrowing',
                            $actor
                        )
                    )
                    ->orWhere(
                        fn ($a) => $this->privacy->scope(
                            $a,
                            'asset_request',
                            $actor
                        )
                    )
            )
            ->whereDate('borrow_date', '<=', $end)
            ->where(
                fn ($q) => $q
                    ->whereDate('return_date', '>=', $start)
                    ->orWhereNull('return_date')
            )
            ->whereNotIn('status', $skip)
            ->get();

        foreach ($borrows as $row) {
            $source = $row->request_type === 'asset_request'
                ? 'asset_request'
                : 'borrowing';

            $this->add(
                $events,
                $actor,
                $source,
                $row,
                $row->borrow_date,
                $source === 'asset_request'
                    ? $row->borrow_date
                    : ($row->return_date ?: $row->borrow_date),
                CalendarActivityPrivacy::TYPES[$source][3],
                $start,
                $end,
                [
                    'service_code' => $row->borrow_code,
                    'pic_name' => $row->pic_name,
                    'pic_phone' => $row->pic_phone,
                    'description' => $row->purpose,
                    'request_type' => $row->request_type,
                ]
            );
        }

        $requests = CalendarSpan::filter(
            EventScheduleRequest::query()
                ->tap(
                    fn ($q) => $this->privacy->scope(
                        $q,
                        'schedule_request',
                        $actor
                    )
                )
                ->where('status', 'pending'),
            $start,
            $end
        )->get();

        foreach ($requests as $row) {
            $this->add(
                $events,
                $actor,
                'pending_schedule',
                $row,
                $row->event_date,
                $row->event_end_date ?: $row->event_date,
                'Pengajuan Jadwal Direktorat (Tentatif)',
                $start,
                $end,
                [
                    'directorate' => $row->directorate,
                    'requester_unit' => $row->requester_unit,
                    'pic_name' => $row->pic_name,
                    'location' => $row->location,
                    'description' => $row->description,
                    'agenda_type' => $row->agenda_type,
                ]
            );
        }

        return $events->sortBy('start')->values();
    }

    private function add(
        Collection $events,
        ?User $actor,
        string $source,
        $row,
        $first,
        $last,
        string $title,
        string $start,
        string $end,
        array $details
    ): void {
        $first = $this->date($first);
        $last = $this->date($last) ?: $first;

        if (!$first) return;
        if ($last < $first) $last = $first;
        if ($first > $end || $last < $start) return;

        $type = $source === 'pending_schedule'
            ? 'schedule_request'
            : $source;

        $owner = $actor &&
            (int) (
                $source === 'pending_schedule'
                    ? $row->requested_by
                    : $row->user_id
            ) === (int) $actor->id;

        $detail = $actor && (
            $owner ||
            $actor->hasPermission(
                CalendarActivityPrivacy::TYPES[$type][1]
            )
        );

        $id = $detail
            ? $source . '-' . $row->id
            : 'calendar-' . $source . '-' . substr(
                hash_hmac(
                    'sha256',
                    (string) $row->id,
                    (string) config('app.key')
                ),
                0,
                24
            );

        $props = [
            'source_type' => $source,
            'source_id' => $detail ? (int) $row->id : null,
            'record_type' => $source === 'pending_schedule'
                ? 'pending_request'
                : (
                    $source === 'humas'
                        ? 'service_request'
                        : (
                            $source === 'borrowing'
                                ? 'borrowing_period'
                                : 'pickup'
                        )
                ),
            'owned_by_me' => (bool) $owner,
            'availability_only' => !$detail,
            'status' => $row->workflow_status ?? $row->status,
            'event_date' => $first,
            'event_end_date' => $last,
            'pickup_date' => $first,
            'return_date' => $source === 'borrowing'
                ? $last
                : null,
        ];

        if ($detail) {
            $props = array_merge($props, $details);
        }

        $event = [
            'id' => $id,
            'title' => $title,
            'start' => $first,
            'end' => Carbon::parse($last)
                ->addDay()
                ->toDateString(),
            'allDay' => true,
            'backgroundColor' => self::COLORS[$source],
            'borderColor' => self::COLORS[$source],
            'textColor' => '#ffffff',
            'extendedProps' => $props,
        ];

        if ($source === 'pending_schedule') {
            $event = CalendarSpan::apply($event, $row);
        }

        $events->push(
            $this->attach($event, $type, $row, $actor)
        );
    }
}