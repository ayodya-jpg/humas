<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $tables = [
            'orders',
            'humas_service_requests',
            'borrow_requests',
        ];

        foreach ($tables as $tableName) {

            Schema::table(
                $tableName,
                function (Blueprint $table) {

                    $table->timestamp('work_started_at')
                        ->nullable();

                }
            );

        }
    }

    public function down(): void
    {
        $tables = [
            'orders',
            'humas_service_requests',
            'borrow_requests',
        ];

        foreach ($tables as $tableName) {

            Schema::table(
                $tableName,
                function (Blueprint $table) {

                    $table->dropColumn('work_started_at');

                }
            );

        }
    }
};
