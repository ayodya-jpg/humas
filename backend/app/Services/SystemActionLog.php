<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class SystemActionLog
{
    public static function record(
        User $actor,
        string $service,
        string $action,
        ?string $targetId = null,
        ?string $targetCode = null
    ): void {

        DB::table('system_action_logs')->insert([

            'actor_id' => $actor->id,

            'actor_name' => mb_substr(
                $actor->name ?: 'Pengguna',
                0,
                255
            ),

            'actor_username' => mb_substr(
                $actor->username ?? '',
                0,
                100
            ),

            'actor_role' => $actor->role,

            'service' => $service,

            'target_id' => $targetId,

            'target_code' => $targetCode !== null
                ? mb_substr($targetCode, 0, 150)
                : null,

            'action' => $action,

            'created_at' => now(),

        ]);
    }
}