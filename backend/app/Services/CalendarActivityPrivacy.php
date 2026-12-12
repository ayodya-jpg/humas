<?php
namespace App\Services;

use App\Models\{User,EventSchedule,CalendarContent,HumasServiceRequest,Order,BorrowRequest,EventScheduleRequest};
use Illuminate\Database\Eloquent\{Builder,Model};
use RuntimeException;

class CalendarActivityPrivacy
{
    public const TYPES = [
        'agenda'=>[EventSchedule::class,'schedule.details.view','schedule.manage','Agenda Kalender'],
        'content'=>[CalendarContent::class,'schedule.content.view','schedule.content.manage','Calendar of Content'],
        'humas'=>[HumasServiceRequest::class,'approval.humas.view','approval.humas.process','Liputan HUMAS'],
        'merchandise'=>[Order::class,'approval.merchandise.view','approval.merchandise.process','Merchandise'],
        'borrowing'=>[BorrowRequest::class,'approval.borrowing.view','approval.borrowing.process','Peminjaman SEKPiM'],
        'asset_request'=>[BorrowRequest::class,'approval.borrowing.view','approval.borrowing.process','Request Kop, Amplop & Map'],
        'schedule_request'=>[EventScheduleRequest::class,'approval.directorate.view','approval.directorate.process','Pengajuan Jadwal Direktorat'],
    ];

    private string $path;
    private ?array $entries = null;

    public function __construct(?string $path = null)
    {
        $this->path = $path
            ?? storage_path('app/private/calendar-activity-privacy.json');
    }

    private function entries(): array
    {
        if ($this->entries !== null) return $this->entries;

        if (!is_file($this->path)) return $this->entries = [];

        $raw = file_get_contents($this->path);

        if ($raw === false || $raw === '') {
            throw new RuntimeException(
                'Pengaturan privasi aktivitas tidak dapat dibaca.'
            );
        }

        $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);

        if (!is_array($data['entries'] ?? null)) {
            throw new RuntimeException(
                'Struktur privasi aktivitas tidak valid.'
            );
        }

        foreach ($data['entries'] as $key => $row) {
            if (
                !preg_match(
                    '/^(agenda|content|humas|merchandise|borrowing|asset_request|schedule_request):[1-9][0-9]*$/',
                    (string) $key
                ) ||
                !in_array(
                    $row['public_mode'] ?? null,
                    ['off', 'login', 'all'],
                    true
                ) ||
                !is_bool($row['private_enabled'] ?? null) ||
                !is_string($row['revision'] ?? null) ||
                (
                    str_starts_with($key, 'content:') &&
                    $row['public_mode'] !== 'off'
                )
            ) {
                throw new RuntimeException(
                    'Data privasi aktivitas tidak valid.'
                );
            }
        }

        return $this->entries = $data['entries'];
    }

    public function canManage(?User $actor, string $type): bool
    {
        return isset(self::TYPES[$type]) &&
            $actor &&
            $actor->hasPermission(self::TYPES[$type][1]) &&
            $actor->hasPermission(self::TYPES[$type][2]);
    }

    public function canManageAny(?User $actor): bool
    {
        foreach (array_keys(self::TYPES) as $type) {
            if ($this->canManage($actor, $type)) return true;
        }

        return false;
    }

    public function defaults(string $type, Model $row): array
    {
        if ($type === 'content') {
            return [
                'public_mode' => 'off',
                'private_enabled' => true,
                'revision' => 'default',
            ];
        }

        if ($type === 'agenda') {
            return [
                'public_mode' => $row->is_public ? 'all' : 'off',
                'private_enabled' => !(bool) $row->is_public,
                'revision' => 'default',
            ];
        }

        return [
            'public_mode' => 'login',
            'private_enabled' => false,
            'revision' => 'default',
        ];
    }

    public function rule(string $type, Model $row): array
    {
        return $this->entries()[$type . ':' . $row->getKey()]
            ?? $this->defaults($type, $row);
    }

    public function allowed(
        string $type,
        array $rule,
        ?User $actor
    ): bool {
        if ($type === 'content') {
            return (bool) $rule['private_enabled'] &&
                (
                    $actor?->hasPermission('schedule.content.view')
                    ?? false
                );
        }

        return $rule['public_mode'] === 'all' ||
            (
                $rule['public_mode'] === 'login' &&
                $actor !== null
            ) ||
            (
                $rule['private_enabled'] &&
                (
                    $actor?->hasPermission(self::TYPES[$type][1])
                    ?? false
                )
            );
    }

    public function calendarTicketReadable(
        string $type,
        Model $row,
        ?User $actor
    ): bool {
        if (
            !$actor ||
            !in_array(
                $type,
                ['merchandise', 'borrowing', 'asset_request', 'schedule_request'],
                true
            )
        ) {
            return true;
        }

        if ($actor->role === 'superadmin') {
            return true;
        }

        if (in_array(
            $actor->role,
            ['admin', 'admin_humas', 'admin_sekpim'],
            true
        )) {
            return $actor->hasPermission(self::TYPES[$type][1]);
        }

        $owner = $type === 'schedule_request'
            ? $row->requested_by
            : $row->user_id;

        return (int) $owner === (int) $actor->id;
    }

    public function scopeCalendarOwnership(
        Builder $query,
        string $type,
        ?User $actor
    ): Builder {
        if (
            !$actor ||
            !in_array(
                $type,
                ['merchandise', 'borrowing', 'asset_request', 'schedule_request'],
                true
            )
        ) {
            return $query;
        }

        if ($actor->role === 'superadmin') {
            return $query;
        }

        if (in_array(
            $actor->role,
            ['admin', 'admin_humas', 'admin_sekpim'],
            true
        )) {
            return $actor->hasPermission(self::TYPES[$type][1])
                ? $query
                : $query->whereRaw('1 = 0');
        }

        $owner = $type === 'schedule_request'
            ? 'requested_by'
            : 'user_id';

        return $query->where(
            $query->getModel()->qualifyColumn($owner),
            $actor->id
        );
    }

    public function canRead(
        string $type,
        Model $row,
        ?User $actor
    ): bool {
        if (!$this->calendarTicketReadable($type, $row, $actor)) {
            return false;
        }

        return $this->allowed(
            $type,
            $this->rule($type, $row),
            $actor
        );
    }

    public function meta(
        string $type,
        Model $row,
        ?User $actor
    ): array {
        $rule = $this->rule($type, $row);

        return [
            'type' => $type,
            'id' => (int) $row->getKey(),
            'public_mode' => $rule['public_mode'],
            'private_enabled' => $rule['private_enabled'],
            'can_manage' => $this->canManage($actor, $type) && $this->calendarTicketReadable($type, $row, $actor),
            'version' => hash(
                'sha256',
                $type . ':' . $row->getKey() . ':' .
                json_encode($rule)
            ),
            'label' => self::TYPES[$type][3],
        ];
    }

    public function scope(
        Builder $query,
        string $type,
        ?User $actor
    ): Builder {
        $query = $this->scopeCalendarOwnership($query, $type, $actor);

        abort_unless(isset(self::TYPES[$type]), 404);

        if ($type === 'asset_request') {
            $query->where('request_type', 'asset_request');
        }

        if ($type === 'borrowing') {
            $query->where(
                fn ($q) => $q
                    ->where('request_type', '!=', 'asset_request')
                    ->orWhereNull('request_type')
            );
        }

        $overrides = [];
        $visible = [];

        foreach ($this->entries() as $key => $rule) {
            if (!str_starts_with($key, $type . ':')) continue;

            $id = (int) substr($key, strlen($type) + 1);
            $overrides[] = $id;

            if ($this->allowed($type, $rule, $actor)) {
                $visible[] = $id;
            }
        }

        $id = $query->getModel()->qualifyColumn('id');

        return $query->where(function ($q) use (
            $type,
            $actor,
            $overrides,
            $visible,
            $id
        ) {
            $q->where(function ($base) use (
                $type,
                $actor,
                $overrides,
                $id
            ) {
                if ($overrides) {
                    $base->whereNotIn($id, $overrides);
                }

                if ($type === 'agenda') {
                    if (!(
                        $actor?->hasPermission('schedule.details.view')
                        ?? false
                    )) {
                        $base->where('is_public', true);
                    }
                } elseif ($type === 'content') {
                    if (!(
                        $actor?->hasPermission('schedule.content.view')
                        ?? false
                    )) {
                        $base->whereRaw('1 = 0');
                    }
                } elseif (!$actor) {
                    $base->whereRaw('1 = 0');
                }
            });

            if ($visible) {
                $q->orWhereIn($id, $visible);
            }
        });
    }

    public function find(string $type, int $id): Model
    {
        abort_unless(isset(self::TYPES[$type]), 404);

        $class = self::TYPES[$type][0];
        $row = $class::query()->findOrFail($id);

        if (in_array($type, ['borrowing', 'asset_request'], true)) {
            abort_unless(
                ($row->request_type === 'asset_request') ===
                ($type === 'asset_request'),
                404
            );
        }

        return $row;
    }

    public function save(
        string $type,
        Model $row,
        User $actor,
        string $mode,
        bool $private,
        string $version
    ): array {
                abort_unless(
            $this->canManage($actor, $type) &&
            $this->calendarTicketReadable($type, $row, $actor),
            403
        );

        abort_unless(
            in_array($mode, ['off', 'login', 'all'], true),
            422
        );

        abort_if(
            $type === 'content' && $mode !== 'off',
            422,
            'Calendar of Content tetap memerlukan permission khusus.'
        );

        $directory = dirname($this->path);

        if (
            !is_dir($directory) &&
            !mkdir($directory, 0700, true) &&
            !is_dir($directory)
        ) {
            throw new RuntimeException(
                'Folder privasi gagal dibuat.'
            );
        }

        $lock = fopen($this->path . '.lock', 'c');

        if ($lock === false) {
            throw new RuntimeException(
                'Kunci privasi tidak tersedia.'
            );
        }

        $temp = null;

        try {
            if (!flock($lock, LOCK_EX)) {
                throw new RuntimeException(
                    'Privasi sedang diperbarui.'
                );
            }

            $this->entries = null;

            if ($row->exists) $row->refresh();

            abort_unless(
                hash_equals(
                    $this->meta($type, $row, $actor)['version'],
                    $version
                ),
                409,
                'Privasi aktivitas berubah. Muat ulang sebelum menyimpan.'
            );

            $entries = $this->entries();

            $entries[$type . ':' . $row->getKey()] = [
                'public_mode' => $mode,
                'private_enabled' => $private,
                'revision' => bin2hex(random_bytes(16)),
            ];

            $json = json_encode(
                ['entries' => $entries],
                JSON_PRETTY_PRINT |
                JSON_UNESCAPED_SLASHES |
                JSON_THROW_ON_ERROR
            );

            $temp = tempnam($directory, 'activity_');

            if (
                $temp === false ||
                file_put_contents($temp, $json, LOCK_EX) !== strlen($json)
            ) {
                throw new RuntimeException(
                    'Privasi gagal ditulis.'
                );
            }

            if (DIRECTORY_SEPARATOR !== '\\') {
                chmod($temp, 0600);
            }

            if (!rename($temp, $this->path)) {
                throw new RuntimeException(
                    'Privasi gagal disimpan.'
                );
            }

            $temp = null;
            $this->entries = $entries;

            return $this->meta($type, $row, $actor);
        } finally {
            if (is_string($temp) && is_file($temp)) unlink($temp);

            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    public function history(
        Builder $query,
        ?User $actor
    ): Builder {
        $query->where(function ($q) use ($actor) {
            $q->whereHas(
                'eventSchedule',
                fn ($event) => $this->scope(
                    $event,
                    'agenda',
                    $actor
                )
            );

            if (
                $actor?->hasPermission('schedule.manage') &&
                $actor->hasPermission('schedule.activity.view')
            ) {
                $q->orWhereNull('event_schedule_id');
            }
        });

        if (!(
            $actor?->hasPermission('schedule.details.view')
            ?? false
        )) {
            foreach (['old_values', 'new_values'] as $column) {
                $query->where(
                    fn ($q) => $q
                        ->whereNull($column)
                        ->orWhere($column . '->is_public', true)
                );
            }
        }

        return $query;
    }

    public function dated(
        string $type,
        string $start,
        string $end
    ): Builder {
        $class = self::TYPES[$type][0];
        $query = $class::query();

        if (in_array(
            $type,
            ['agenda', 'content', 'schedule_request'],
            true
        )) {
            return CalendarSpan::filter($query, $start, $end);
        }

        if (in_array(
            $type,
            ['borrowing', 'asset_request'],
            true
        )) {
            if ($type === 'asset_request') {
                return $query
                    ->where('request_type', 'asset_request')
                    ->whereDate('borrow_date', '>=', $start)
                    ->whereDate('borrow_date', '<=', $end);
            }

            return $query
                ->where(
                    fn ($q) => $q
                        ->where('request_type', '!=', 'asset_request')
                        ->orWhereNull('request_type')
                )
                ->whereDate('borrow_date', '<=', $end)
                ->where(
                    fn ($q) => $q
                        ->whereDate('return_date', '>=', $start)
                        ->orWhereNull('return_date')
                );
        }

        $date = $type === 'merchandise'
            ? 'pickup_date'
            : 'event_date';

        return $query
            ->whereDate($date, '>=', $start)
            ->whereDate($date, '<=', $end);
    }

    public function title(string $type, Model $row): string
    {
        return match ($type) {
            'agenda', 'content', 'schedule_request' =>
                (string) $row->title,

            'humas' =>
                (string) ($row->coverage_type ?: 'Liputan HUMAS'),

            'merchandise' =>
                (string) ($row->event_name ?: $row->order_code),

            default =>
                (string) ($row->purpose ?: $row->borrow_code),
        };
    }

    public function detailUrl(string $type, Model $row): ?string
    {
        return match ($type) {
            'humas' => '/admin/humas-services/' . $row->getKey(),
            'merchandise' => '/admin/orders/' . $row->getKey(),
            'borrowing', 'asset_request' =>
                '/admin/borrow-requests/' . $row->getKey(),
            'schedule_request' =>
                '/admin/director-schedule/requests',
            default => null,
        };
    }
}
