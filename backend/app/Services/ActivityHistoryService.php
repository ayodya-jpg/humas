<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Query\Builder;

class ActivityHistoryService
{
    public const SERVICES = [
        'devices' => 'Perangkat Online',
        'merchandise' => 'Merchandise',
        'humas' => 'Layanan HUMAS',
        'borrowing' => 'Peminjaman Barang',
        'asset_request' => 'Request Kop, Amplop & Map Kop Map Amplop Tel-U',
        'directorate_schedule' => 'Jadwal Direktorat',
        'products' => 'Master Barang',
        'categories' => 'Master Kategori',
        'users' => 'Manajemen User',
        'units' => 'Manajemen Unit',
        'contacts' => 'Kontak dan PIC Layanan',
        'settings' => 'Pengaturan Layanan',
        'calendar' => 'Kalender',
        'calendar_content' => 'Calendar of Content',
        'recovery' => 'Pemulihan Akun',
        'account' => 'Keamanan Akun',
        'authentication' => 'Autentikasi Akun',
        'dashboard' => 'Dashboard',
        'sla' => 'Laporan SLA',
        'activity_history' => 'Riwayat Aktivitas',
    ];

    public const ACTIONS = [
        'result_revision_requested' => 'Meminta Revisi Hasil HUMAS',
        'result_revision_completed' => 'Mengirim Hasil Revisi HUMAS',
        'permissions_updated' => 'Mengubah Hak Akses User',
        'device_force_logout' => 'Logout Paksa Perangkat',
        'submitted' => 'Mengajukan',
        'approved' => 'Menyetujui',
        'rejected' => 'Menolak',
        'revision_requested' => 'Meminta revisi',
        'resubmitted' => 'Mengajukan ulang',
        'work_started' => 'Memulai proses',
        'handed_over' => 'Menyerahkan barang',
        'returned' => 'Menerima pengembalian',
        'completed' => 'Menyelesaikan',
        'items_added' => 'Menambahkan barang',
        'created' => 'Menambahkan data',
        'updated' => 'Memperbarui data',
        'deleted' => 'Menghapus data',
        'status_updated' => 'Mengubah status',
        'recovery_decided' => 'Memproses pemulihan akun',
        'units_synchronized' => 'Sinkronisasi unit pengguna',
        'profile_updated' => 'Memperbarui profil',
        'security_updated' => 'Memperbarui keamanan akun',
        'login' => 'Login',
        'logout' => 'Logout',
        'exported' => 'Export Excel',
    ];

    public const ROLES = [
        'superadmin' => 'Superadmin',
        'admin' => 'Admin',
        'admin_humas' => 'Admin HUMAS',
        'admin_sekpim' => 'Admin SEKPiM',
        'user' => 'User',
    ];

    public function authorize(User $actor): void
    {
        abort_unless(
            $actor->hasPermission(
                'monitoring.actions.view'
            ),
            403
        );
    }

    public function query(
        User $actor,
        string $search = ''
    ): Builder {
        $this->authorize($actor);

        $query = DB::table(
            'system_action_logs'
        );

        /*
         * Superadmin dapat melihat seluruh log.
         * Admin lain mengikuti permission layanan.
         */

        if ($actor->role !== 'superadmin') {

            $permissions = [
                'merchandise' => [
                    'approval.merchandise.view',
                ],
                'humas' => [
                    'approval.humas.view',
                ],
                'borrowing' => [
                    'approval.borrowing.view',
                ],
                'asset_request' => [
                    'approval.borrowing.view',
                ],
                'directorate_schedule' => [
                    'approval.directorate.view',
                ],
                'calendar' => [
                    'schedule.activity.view',
                    'schedule.manage',
                ],
                'calendar_content' => [
                    'schedule.content.view',
                ],
                'products' => [
                    'products.manage',
                ],
                'categories' => [
                    'categories.manage',
                ],
                'units' => [
                    'units.manage',
                ],
                'users' => [
                    'users.profiles.manage',
                ],
                'contacts' => [
                    'settings.contacts.manage',
                ],
                'settings' => [
                    'settings.services.manage',
                    'settings.rules.manage',
                ],
                'recovery' => [
                    'users.recovery.process',
                ],
                'dashboard' => [
                    'dashboard.view',
                ],
                'sla' => [
                    'dashboard.sla.view',
                ],
            ];

            $allowed = [];

            foreach (
                $permissions as $service => $keys
            ) {
                foreach ($keys as $permission) {

                    if (
                        $actor->hasPermission(
                            $permission
                        )
                    ) {
                        $allowed[] = $service;
                        break;
                    }
                }
            }

            $query->where(
                function ($q) use ($actor, $allowed) {

                    $q->where(
                        'actor_id',
                        $actor->id
                    );

                    if ($allowed !== []) {
                        $q->orWhereIn(
                            'service',
                            $allowed
                        );
                    }
                }
            );
        }

        /*
         * Content privacy is enforced separately,
         * including records made by the actor.
         */

        if (
            !$actor->hasPermission(
                'schedule.content.view'
            )
        ) {
            $query->where(
                'service',
                '!=',
                'calendar_content'
            );
        }

        /*
         * One search box.
         * Multiple words are combined with AND.
         * Each word may match any searchable field.
         */

        $words = preg_split(
            '/\s+/u',
            trim($search),
            -1,
            PREG_SPLIT_NO_EMPTY
        ) ?: [];

        foreach (array_slice($words, 0, 12) as $word) {

            $word = mb_strtolower($word);

            $services = $this->matchingKeys(
                self::SERVICES,
                $word
            );

            $actions = $this->matchingKeys(
                self::ACTIONS,
                $word
            );

            $roles = $this->matchingKeys(
                self::ROLES,
                $word
            );

            $like = '%' . $word . '%';

            $query->where(
                function ($q) use (
                    $like,
                    $services,
                    $actions,
                    $roles
                ) {
                    $q->where(
                        'actor_name',
                        'like',
                        $like
                    )
                    ->orWhere(
                        'actor_username',
                        'like',
                        $like
                    )
                    ->orWhere(
                        'actor_role',
                        'like',
                        $like
                    )
                    ->orWhere(
                        'service',
                        'like',
                        $like
                    )
                    ->orWhere(
                        'action',
                        'like',
                        $like
                    )
                    ->orWhere(
                        'target_code',
                        'like',
                        $like
                    )
                    ->orWhere(
                        'target_id',
                        'like',
                        $like
                    )
                    ->orWhere(
                        'created_at',
                        'like',
                        $like
                    );

                    if ($services !== []) {
                        $q->orWhereIn(
                            'service',
                            $services
                        );
                    }

                    if ($actions !== []) {
                        $q->orWhereIn(
                            'action',
                            $actions
                        );
                    }

                    if ($roles !== []) {
                        $q->orWhereIn(
                            'actor_role',
                            $roles
                        );
                    }
                }
            );
        }

        return $query;
    }

    private function matchingKeys(
        array $labels,
        string $word
    ): array {
        $result = [];

        foreach ($labels as $key => $label) {

            if (
                str_contains(
                    mb_strtolower($label),
                    $word
                ) ||
                str_contains(
                    mb_strtolower($key),
                    $word
                )
            ) {
                $result[] = $key;
            }
        }

        return $result;
    }
}