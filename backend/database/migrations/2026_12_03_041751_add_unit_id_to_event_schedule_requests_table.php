
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table(
            'event_schedule_requests',
            function (Blueprint $table) {

                $table->foreignId('unit_id')
                    ->nullable()
                    ->after('requested_by')
                    ->constrained('organizational_units')
                    ->restrictOnDelete();

            }
        );
    }

    public function down(): void
    {
        Schema::table(
            'event_schedule_requests',
            function (Blueprint $table) {

                $table->dropForeign(['unit_id']);

                $table->dropColumn('unit_id');

            }
        );
    }
};
