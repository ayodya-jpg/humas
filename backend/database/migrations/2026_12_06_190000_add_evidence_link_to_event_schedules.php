<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasColumn('event_schedules', 'evidence_link')) {
            Schema::table('event_schedules', function (Blueprint $table) {
                $table->text('evidence_link')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('event_schedules', 'evidence_link')) {
            Schema::table('event_schedules', function (Blueprint $table) {
                $table->dropColumn('evidence_link');
            });
        }
    }
};