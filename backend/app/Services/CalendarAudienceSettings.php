<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class CalendarAudienceSettings
{
    public const SERVICES = [
        'directorate' => ['Agenda Direktorat', 'schedule.details.view'],
        'other' => ['Agenda Lainnya', 'schedule.details.view'],
        'humas' => ['Liputan HUMAS', 'approval.humas.view'],
        'merchandise' => ['Merchandise', 'approval.merchandise.view'],
        'borrowing' => ['Peminjaman SEKPiM', 'approval.borrowing.view'],
        'asset_request' => ['Request Kop, Amplop & Map', 'approval.borrowing.view'],
        'schedule_request' => ['Pengajuan Jadwal Direktorat', 'approval.directorate.view'],
    ];

    private string $path;
    private ?array $snapshot = null;

    public function __construct(?string $path = null)
    {
        $this->path = $path
            ?? storage_path('app/private/calendar-audience.json');
    }

    public function defaults(): array
    {
        $rows = [];

        foreach (self::SERVICES as $key => $definition) {
            $rows[] = [
                'service' => $key,
                'public_mode' => 'all',
                'private_enabled' => in_array(
                    $key,
                    ['directorate', 'other'],
                    true
                ),
            ];
        }

        return $rows;
    }

    private function validateRows(array $rows): array
    {
        $keys = array_column($rows, 'service');
        sort($keys);

        $expected = array_keys(self::SERVICES);
        sort($expected);

        if ($keys !== $expected) {
            throw ValidationException::withMessages([
                'services' => 'Daftar layanan tidak lengkap atau berulang.',
            ]);
        }

        foreach ($rows as $row) {
            if (
                !in_array(
                    $row['public_mode'] ?? null,
                    ['all', 'login', 'off'],
                    true
                ) ||
                !is_bool($row['private_enabled'] ?? null)
            ) {
                throw ValidationException::withMessages([
                    'services' => 'Pilihan visibilitas tidak valid.',
                ]);
            }
        }

        return array_map(fn ($row) => [
            'service' => $row['service'],
            'public_mode' => $row['public_mode'],
            'private_enabled' => $row['private_enabled'],
        ], $rows);
    }

    public function read(): array
    {
        if ($this->snapshot !== null) {
            return $this->snapshot;
        }

        $raw = is_file($this->path)
            ? file_get_contents($this->path)
            : '';

        if ($raw === false) {
            throw new RuntimeException(
                'Pengaturan kalender tidak dapat dibaca.'
            );
        }

        if ($raw === '') {
            if (is_file($this->path)) {
                throw new RuntimeException(
                    'File pengaturan kalender kosong.'
                );
            }

            $rows = $this->defaults();
        } else {
            $data = json_decode(
                $raw,
                true,
                512,
                JSON_THROW_ON_ERROR
            );

            $rows = $this->validateRows(
                $data['services'] ?? []
            );
        }

        return $this->snapshot = [
            'version' => hash('sha256', $raw),
            'services' => $rows,
        ];
    }

    public function save(array $rows, string $version): array
    {
        $rows = $this->validateRows($rows);
        $directory = dirname($this->path);

        if (
            !is_dir($directory) &&
            !mkdir($directory, 0700, true) &&
            !is_dir($directory)
        ) {
            throw new RuntimeException(
                'Folder pengaturan gagal dibuat.'
            );
        }

        $lock = fopen($this->path . '.lock', 'c');

        if ($lock === false) {
            throw new RuntimeException(
                'Kunci pengaturan tidak tersedia.'
            );
        }

        $temp = null;

        try {
            if (!flock($lock, LOCK_EX)) {
                throw new RuntimeException(
                    'Pengaturan sedang digunakan.'
                );
            }

            $this->snapshot = null;

            abort_unless(
                hash_equals($this->read()['version'], $version),
                409,
                'Pengaturan berubah. Muat ulang sebelum menyimpan.'
            );

            $json = json_encode(
                ['services' => $rows],
                JSON_PRETTY_PRINT |
                JSON_UNESCAPED_SLASHES |
                JSON_THROW_ON_ERROR
            );

            $temp = tempnam($directory, 'calendar_');

            if (
                $temp === false ||
                file_put_contents($temp, $json, LOCK_EX) !== strlen($json)
            ) {
                throw new RuntimeException(
                    'Pengaturan gagal ditulis.'
                );
            }

            if (DIRECTORY_SEPARATOR !== '\\') {
                chmod($temp, 0600);
            }

            if (!rename($temp, $this->path)) {
                throw new RuntimeException(
                    'Pengaturan gagal disimpan.'
                );
            }

            $temp = null;
            $this->snapshot = null;

            return $this->read();
        } finally {
            if (is_string($temp) && is_file($temp)) {
                unlink($temp);
            }

            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    public function permits(
        string $service,
        ?User $actor,
        bool $recordPublic = true
    ): bool {
        if (!isset(self::SERVICES[$service])) {
            return false;
        }

        $row = collect($this->read()['services'])
            ->firstWhere('service', $service);

        $public =
            $row['public_mode'] === 'all' ||
            (
                $row['public_mode'] === 'login' &&
                $actor !== null
            );

        return ($recordPublic && $public) ||
            (
                $row['private_enabled'] &&
                (
                    $actor?->hasPermission(
                        self::SERVICES[$service][1]
                    ) ?? false
                )
            );
    }

    public function official(
        Builder $query,
        ?User $actor
    ): Builder {
        return $query->where(function ($q) use ($actor) {
            $q->whereRaw('1 = 0');

            foreach (['directorate', 'other'] as $type) {
                if (
                    !$this->permits($type, $actor, true) &&
                    !$this->permits($type, $actor, false)
                ) {
                    continue;
                }

                $q->orWhere(function ($part) use ($type, $actor) {
                    $type === 'other'
                        ? $part->where('directorate', 'lainnya')
                        : $part->where('directorate', '!=', 'lainnya');

                    if (!$this->permits($type, $actor, false)) {
                        $part->where('is_public', true);
                    }
                });
            }
        });
    }

    public function history(
        Builder $query,
        ?User $actor
    ): Builder {
        $query->where(function ($q) use ($actor) {
            $q->whereHas(
                'eventSchedule',
                fn ($event) => $this->official($event, $actor)
            )->orWhereNull('event_schedule_id');
        });

        foreach (['old_values', 'new_values'] as $column) {
            $query->where(function ($q) use ($column, $actor) {
                $q->whereNull($column);

                foreach (['directorate', 'other'] as $type) {
                    if (
                        !$this->permits($type, $actor, true) &&
                        !$this->permits($type, $actor, false)
                    ) {
                        continue;
                    }

                    $q->orWhere(function ($part) use (
                        $column,
                        $type,
                        $actor
                    ) {
                        $type === 'other'
                            ? $part->where(
                                $column . '->directorate',
                                'lainnya'
                            )
                            : $part->where(
                                $column . '->directorate',
                                '!=',
                                'lainnya'
                            );

                        if (!$this->permits($type, $actor, false)) {
                            $part->where(
                                $column . '->is_public',
                                true
                            );
                        }
                    });
                }
            });
        }

        return $query->where(function ($q) {
            $q->whereNotNull('old_values')
                ->orWhereNotNull('new_values');
        });
    }
}
