<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CalendarAudienceSettings;
use App\Services\CalendarAudienceEvents;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CalendarAudienceController extends Controller
{
    public function settings(Request $request)
    {
        abort(410, 'Privasi diatur per aktivitas melalui kalender.');
    }

    public function update(Request $request)
    {
        abort(410, 'Privasi diatur per aktivitas melalui kalender.');
    }

    private function dates(Request $request): array
    {
        $data = $request->validate([
            'start' => ['nullable', 'date_format:Y-m-d'],
            'end' => ['nullable', 'date_format:Y-m-d'],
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
            422,
            'Rentang kalender maksimal 371 hari.'
        );

        return [$start, $end];
    }

    public function events(Request $request)
    {
        abort_unless($request->user(), 401);

        [$start, $end] = $this->dates($request);

        $events = app(CalendarAudienceEvents::class)->events(
            $request->user(),
            $start,
            $end
        );

        $summary = ['total' => $events->count()];

        foreach ([
            'directorate',
            'other',
            'humas',
            'merchandise',
            'borrowing',
            'asset_request',
            'pending_schedule',
        ] as $source) {
            $summary[$source] = $events
                ->where('extendedProps.source_type', $source)
                ->count();
        }

        return response()->json([
            'success' => true,
            'data' => [
                'events' => $events,
                'summary' => $summary,
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function publicEvents(Request $request)
    {
        [$start, $end] = $this->dates($request);

        // Endpoint publik selalu menggunakan konteks tamu.
        $events = app(CalendarAudienceEvents::class)
            ->events(null, $start, $end)
            ->map(function ($event) {
                $p = $event['extendedProps'];
                $source = $p['source_type'];

                return [
                    'id' => $event['id'],
                    'title' => $event['title'],
                    'start' => $event['start'],
                    'end' => $event['end'],
                    'allDay' => $event['allDay'],
                    'all_day' => $event['allDay'],
                    'color' => $event['backgroundColor'],
                    'directorate' => $p['directorate'] ?? $source,
                    'event_date' => $p['event_date'],
                    'event_end_date' => $p['event_end_date'],
                    'start_time' => $p['start_time'] ?? null,
                    'end_time' => $p['end_time'] ?? null,
                    'location' => $p['location'] ?? null,
                    'description' => $p['description'] ?? null,
                    'agenda_type' => $p['agenda_type']
                        ?? CalendarAudienceSettings::SERVICES[
                            $source === 'pending_schedule'
                                ? 'schedule_request'
                                : $source
                        ][0],
                    'is_public' => true,
                ];
            });

        return response()->json([
            'success' => true,
            'data' => $events,
        ])->header('Cache-Control', 'no-store');
    }
}
