<?php

namespace App\Services;

use App\Models\User;

class UserDelegation
{
    /*
     * Permission administratif sensitif hanya dapat
     * diberikan oleh Superadmin.
     */

    public const RESERVED_PERMISSIONS = [
        'users.manage',
        'users.create',
        'users.update',
        'users.delete',
        'users.permissions.manage',
        'users.profiles.manage',
        'users.recovery.process',
    ];

    public static function grantable(User $actor): array
    {
        if ($actor->isSuperadmin()) {
            return User::AVAILABLE_PERMISSIONS;
        }

        return array_values(array_diff(
            $actor->getPermissionList(),
            self::RESERVED_PERMISSIONS
        ));
    }

    public static function canGrant(
        User $actor,
        array $permissions
    ): bool {
        if ($actor->isSuperadmin()) {
            return true;
        }

        if (!$actor->hasPermission(
            'users.permissions.manage'
        )) {
            return false;
        }

        $effective = User::expandImpliedPermissions(
            $permissions
        );

        return empty(array_diff(
            $effective,
            self::grantable($actor)
        ));
    }

    public static function canTarget(
        User $actor,
        User $target
    ): bool {
        if ($actor->isSuperadmin()) {
            return true;
        }

        if ((int) $actor->id === (int) $target->id) {
            return false;
        }

        if ($target->isSuperadmin()) {
            return false;
        }

        return empty(array_diff(
            $target->getPermissionList(),
            self::grantable($actor)
        ));
    }

    public static function canEdit(
        User $actor,
        User $target
    ): bool {
        return self::canTarget($actor, $target) &&
            $actor->hasAnyPermission([
                'users.update',
                'users.permissions.manage',
            ]);
    }

    public static function canDelete(
        User $actor,
        User $target
    ): bool {
        return
            (int) $actor->id !== (int) $target->id &&
            self::canTarget($actor, $target) &&
            $actor->hasPermission('users.delete');
    }
}