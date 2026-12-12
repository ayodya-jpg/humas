<?php
namespace App\Services;

use App\Models\EventSchedule;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class CalendarVisibility
{
    public static function privateAccess(?User $actor): bool
    {
        return $actor?->hasPermission('schedule.details.view')
            ?? false;
    }

    public static function apply(
        Builder $query,
        ?User $actor
    ): Builder {
        return app(CalendarActivityPrivacy::class)
            ->scope($query, 'agenda', $actor);
    }

    public static function canRead(
        EventSchedule $event,
        ?User $actor
    ): bool {
        return app(CalendarActivityPrivacy::class)
            ->canRead('agenda', $event, $actor);
    }

    public static function ensureReadable(
        EventSchedule $event,
        ?User $actor
    ): void {
        abort_unless(
            self::canRead($event, $actor),
            404,
            'Agenda tidak ditemukan.'
        );
    }

    public static function history(
        Builder $query,
        ?User $actor
    ): Builder {
        return app(CalendarActivityPrivacy::class)
            ->history($query, $actor);
    }
}