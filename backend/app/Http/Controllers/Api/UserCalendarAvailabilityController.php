<?php

namespace App\Http\Controllers\Api;

use App\Services\CalendarSpan;

use App\Http\Controllers\Controller;
use App\Models\BorrowRequest;
use App\Models\EventScheduleRequest;
use App\Models\HumasServiceRequest;
use App\Models\Order;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserCalendarAvailabilityController extends Controller
{
    private const COLORS = [
        'humas' => '#2563EB',
        'merchandise' => '#9333EA',
        'asset_request' => '#0891B2',
        'borrowing' => '#047857',
        'pending_schedule' => '#D97706',
    ];

    private function date(mixed $value): ?string
    {
        return $value
            ? Carbon::parse($value)->toDateString()
            : null;
    }

    private function normalizeStatus(?string $value): string
    {
        return match ($value) {
            'approved',
            'completed',
            'returned',
            'borrowed',
            'revision' => $value,

            default => 'pending',
        };
    }

    /*
    |--------------------------------------------------------------------------
    | MEMBUAT EVENT KALENDER
    |--------------------------------------------------------------------------
    |
    | Pengajuan milik sendiri:
    | - Menampilkan informasi pengajuan.
    |
    | Pengajuan milik orang lain hanya tersedia untuk admin
    | dengan permission layanan terkait dan superadmin.
    |
    | Data pribadi dan kode pengajuan
    | tidak diberikan kepada user lain.
    |
    */

    private function makeEvent(
        string $source,
        int $id,
        ?string $startDate,
        ?string $endDate,
        string $privateTitle,
        string $publicTitle,
        ?string $status,
        bool $isOwner,
        string $recordType,
        array $details = []
    ): ?array {
        if (!$startDate) {
            return null;
        }

        $endDate ??= $startDate;

        return [
            'id' => "{$source}-{$id}",
            'title' => $privateTitle,
            'start' => $startDate,
            'end' => Carbon::parse($endDate)->addDay()->toDateString(),
            'allDay' => true,
            'backgroundColor' => self::COLORS[$source],
            'borderColor' => self::COLORS[$source],
            'textColor' => '#ffffff',
            'extendedProps' => array_merge($details, [
                'source_type' => $source,
                'record_type' => $recordType,
                'source_id' => $id,
                'owned_by_me' => $isOwner,
                'availability_only' => false,
                'status' => $this->normalizeStatus($status),
                'event_date' => $startDate,
                'pickup_date' => $startDate,
                'return_date' => $source === 'borrowing'
                    ? $endDate
                    : null,
            ]),
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | INDEX
    |--------------------------------------------------------------------------
    */

    public function index(Request $request): JsonResponse
    {
        return app(\App\Http\Controllers\Api\CalendarAudienceController::class)
            ->events($request);
    }
}
