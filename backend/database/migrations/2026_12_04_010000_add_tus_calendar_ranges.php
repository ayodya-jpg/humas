<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach ([
            'event_schedules',
            'event_schedule_requests',
        ] as $tableName) {

            if (!Schema::hasColumn(
                $tableName,
                'event_end_date'
            )) {

                Schema::table(
                    $tableName,
                    function (Blueprint $table) {

                        $table->date('event_end_date')
                            ->nullable()
                            ->after('event_date');

                    }
                );
            }
        }

        foreach ([
            'requester_unit',
            'pic_name',
        ] as $column) {

            if (!Schema::hasColumn(
                'event_schedules',
                $column
            )) {

                Schema::table(
                    'event_schedules',
                    function (Blueprint $table) use ($column) {

                        $table->string($column, 255)
                            ->nullable();

                    }
                );
            }
        }

        if (
            Schema::getColumnType(
                'event_schedules',
                'directorate'
            ) === 'enum'
        ) {

            Schema::table(
                'event_schedules',
                function (Blueprint $table) {

                    $table->string('directorate', 50)
                        ->change();

                }
            );
        }
    }

    public function down(): void
    {
        throw new RuntimeException(
            'Gunakan backup database untuk pemulihan migration kalender.'
        );
    }
};