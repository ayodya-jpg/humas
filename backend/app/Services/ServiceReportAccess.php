<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class ServiceReportAccess
{
    public const PERMISSIONS = [
        'merchandise' => 'approval.merchandise.view',
        'humas' => 'approval.humas.view',
        'borrowing' => 'approval.borrowing.view',
        'asset_request' => 'approval.borrowing.view',
        'schedule_request' => 'approval.directorate.view',
    ];

    public function personal(User $user): bool
    {
        return !in_array(
            $user->role,
            ['admin', 'admin_humas', 'admin_sekpim', 'superadmin'],
            true
        );
    }

    public function services(User $user): array
    {
        if ($this->personal($user) || $user->role === 'superadmin') {
            return array_keys(self::PERMISSIONS);
        }

        return array_keys(array_filter(
            self::PERMISSIONS,
            fn ($permission) => $user->hasPermission($permission)
        ));
    }

    public function agendas(User $user): bool
    {
        return !$this->personal($user) &&
            $user->hasPermission('approval.directorate.view');
    }

    public function sla(User $user): bool
    {
        return !$this->personal($user) &&
            $user->hasPermission('dashboard.view') &&
            $user->hasPermission('dashboard.sla.view');
    }

    public function apply(
        Builder $query,
        User $user,
        string $service
    ): Builder {
        if (!isset(self::PERMISSIONS[$service])) {
            return $query->whereRaw('1 = 0');
        }

        if ($this->personal($user)) {
            return $query->where(
                $query->getModel()->qualifyColumn(
                    $service === 'schedule_request'
                        ? 'requested_by'
                        : 'user_id'
                ),
                $user->id
            );
        }

        return $user->hasPermission(self::PERMISSIONS[$service])
            ? $query
            : $query->whereRaw('1 = 0');
    }

    public function borrowing(Builder $query, User $user): Builder
    {
        return $this->apply($query, $user, 'borrowing');
    }
}
