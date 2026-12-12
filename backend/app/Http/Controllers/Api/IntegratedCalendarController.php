<?php

namespace App\Http\Controllers\Api;

use App\Services\CalendarSpan;

use App\Http\Controllers\Controller;
use App\Models\BorrowRequest;
use App\Models\EventSchedule;
use App\Models\EventScheduleRequest;
use App\Models\HumasServiceRequest;
use App\Models\Order;
use Carbon\Carbon;
use Illuminate\Http\Request;

class IntegratedCalendarController extends Controller
{
    private const ADMIN_ROLES = [
        'admin',
        'admin_humas',
        'admin_sekpim',
        'superadmin',
    ];

    private const COLORS = [
        'directorate' => '#7F1D1D',
        'other' => '#D97706',
        'humas' => '#2563EB',
        'merchandise' => '#9333EA',
        'asset_request' => '#0891B2',
        'borrowing' => '#047857',
    ];

    private function date($value): ?string
    {
        return $value
            ? Carbon::parse($value)->toDateString()
            : null;
    }

    private function clock($value): ?string
    {
        return $value
            ? substr((string) $value, 0, 5)
            : null;
    }

    private function status(?string $value): string
    {
        return match ($value) {
            'approved',
            'completed',
            'borrowed',
            'returned',
            'revision' => $value,

            'rejected',
            'canceled',
            'cancelled' => 'rejected',

            default => 'pending',
        };
    }

    private function event(
        string $source,
        int $id,
        string $title,
        ?string $date,
        ?string $startTime,
        ?string $endTime,
        bool $allDay,
        ?string $status,
        array $properties = []
    ): ?array {
        if (!$date) {
            return null;
        }

        if (
            !$allDay &&
            (
                !$startTime ||
                !$endTime ||
                $endTime <= $startTime
            )
        ) {
            $allDay = true;
        }

        $color = self::COLORS[$source];

        return [
            'id' => "{$source}-{$id}",
            'title' => $title,

            'start' => $allDay
                ? $date
                : "{$date}T{$startTime}:00",

            'end' => $allDay
                ? null
                : "{$date}T{$endTime}:00",

            'allDay' => $allDay,
            'backgroundColor' => $color,
            'borderColor' => $color,
            'textColor' => '#ffffff',

            'extendedProps' => array_merge([
                'source_type' => $source,
                'source_id' => $id,
                'status' => $this->status($status),
                'event_date' => $date,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'requester_unit' => null,
                'pic_name' => null,
                'location' => null,
                'description' => null,
            ], $properties),
        ];
    }

    public function index(Request $request)
    {
        abort_unless(
            $request->user()?->hasPermission('schedule.integrated.view'),
            403
        );

        return app(\App\Http\Controllers\Api\CalendarAudienceController::class)
            ->events($request);
    }
}
