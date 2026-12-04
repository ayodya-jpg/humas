<?php

namespace App\Services;

use App\Models\EventSchedule;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

class CalendarSpan
{
    public static function date($value): string
    {
        return CarbonImmutable::parse($value)
            ->toDateString();
    }

    public static function normalize(array $data): array
    {
        $start = self::date($data['event_date']);

        $end = self::date(
            $data['event_end_date'] ?? $start
        );

        if ($end < $start) {

            throw ValidationException::withMessages([
                'event_end_date' =>
                    'Tanggal selesai tidak boleh sebelum tanggal mulai.',
            ]);
        }

        if (
            CarbonImmutable::parse($start)
                ->diffInDays(CarbonImmutable::parse($end)) > 365
        ) {

            throw ValidationException::withMessages([
                'event_end_date' =>
                    'Rentang agenda maksimal 366 hari.',
            ]);
        }

        $data['event_date'] = $start;
        $data['event_end_date'] = $end;

        if (!empty($data['all_day'])) {

            $data['start_time'] = null;
            $data['end_time'] = null;

        } elseif (
            empty($data['start_time']) ||
            empty($data['end_time']) ||
            (
                $start === $end &&
                $data['end_time'] <= $data['start_time']
            )
        ) {

            throw ValidationException::withMessages([
                'end_time' =>
                    'Tanggal dan waktu selesai harus setelah waktu mulai.',
            ]);
        }

        return $data;
    }

    public static function bounds(array $data): array
    {
        $start = self::date($data['event_date']);

        $end = self::date(
            $data['event_end_date'] ?? $start
        );

        if (!empty($data['all_day'])) {

            return [
                CarbonImmutable::parse($start)->startOfDay(),

                CarbonImmutable::parse($end)
                    ->addDay()
                    ->startOfDay(),
            ];
        }

        return [
            CarbonImmutable::parse(
                $start.' '.($data['start_time'] ?? '00:00')
            ),

            CarbonImmutable::parse(
                $end.' '.($data['end_time'] ?? '23:59')
            ),
        ];
    }

    public static function overlaps(
        array $first,
        array $second
    ): bool {

        [$a, $b] = self::bounds($first);
        [$c, $d] = self::bounds($second);

        return $a->lt($d) && $b->gt($c);
    }

    public static function filter(
        $query,
        $start = null,
        $end = null
    ) {

        if ($start) {

            $query->whereRaw(
                'COALESCE(event_end_date, event_date) >= ?',
                [self::date($start)]
            );
        }

        if ($end) {

            $query->where(
                'event_date',
                '<=',
                self::date($end)
            );
        }

        return $query;
    }

    public static function conflict(
        $query,
        array $data,
        bool $lock = false
    ): ?EventSchedule {

        self::filter(
            $query,
            $data['event_date'],
            $data['event_end_date'] ??
                $data['event_date']
        );

        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->get()->first(
            fn ($event) => self::overlaps(
                $data,
                $event->getAttributes()
            )
        );
    }

    public static function values(array $data): array
    {
        [$start, $end] = self::bounds($data);

        $allDay = !empty($data['all_day']);

        return [
            'start' => $allDay
                ? $start->toDateString()
                : $start->format('Y-m-d\TH:i:s'),

            'end' => $allDay
                ? $end->toDateString()
                : $end->format('Y-m-d\TH:i:s'),

            'allDay' => $allDay,
        ];
    }

    public static function apply(
        array $event,
        $model
    ): array {

        $event = array_merge(
            $event,
            self::values(
                $model->getAttributes()
            )
        );

        $event['extendedProps']['event_end_date'] =
            self::date(
                $model->event_end_date ??
                $model->event_date
            );

        $event['extendedProps']['all_day'] =
            (bool) $model->all_day;

        return $event;
    }
}