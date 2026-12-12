<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('service_sla_policies', function (Blueprint $table) {
            $table->engine = 'InnoDB';
            $table->string('service', 32)->primary();
            $table->unsignedInteger('approval_seconds')->nullable();
            $table->unsignedInteger('service_seconds')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamps();
        });

        foreach ([
            'merchandise',
            'humas',
            'borrowing',
            'asset_request',
            'schedule_request',
        ] as $service) {
            DB::table('service_sla_policies')->insert([
                'service' => $service,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        Schema::create('service_ticket_sequences', function (Blueprint $table) {
            $table->engine = 'InnoDB';
            $table->unsignedSmallInteger('year')->primary();
            $table->unsignedBigInteger('last_number')->default(0);
        });

        Schema::create('service_ticket_numbers', function (Blueprint $table) {
            $table->engine = 'InnoDB';
            $table->id();
            $table->unsignedSmallInteger('year');
            $table->unsignedBigInteger('number');
            $table->string('service', 32);
            $table->string('code', 64)->unique();
            $table->timestamp('created_at');
            $table->unique(['year', 'number']);
        });

        foreach ([
            'orders',
            'humas_service_requests',
            'borrow_requests',
            'event_schedule_requests',
        ] as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->json('sla_policy_snapshot')->nullable();
            });
        }

        Schema::table('event_schedule_requests', function (Blueprint $table) {
            $table->string('request_code', 64)->nullable()->unique();
        });

        Schema::create('service_sla_alerts', function (Blueprint $table) {
            $table->engine = 'InnoDB';
            $table->id();
            $table->string('service', 32);
            $table->unsignedBigInteger('ticket_id');
            $table->string('stage', 16);
            $table->string('code', 64);
            $table->unsignedInteger('target_seconds');
            $table->unsignedBigInteger('actual_seconds');
            $table->timestamp('detected_at');
            $table->timestamp('resolved_at')->nullable();
            $table->unique(['service', 'ticket_id', 'stage']);
            $table->index(['service', 'resolved_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('service_sla_alerts');

        Schema::table(
            'event_schedule_requests',
            fn (Blueprint $table) =>
                $table->dropColumn('request_code')
        );

        foreach ([
            'orders',
            'humas_service_requests',
            'borrow_requests',
            'event_schedule_requests',
        ] as $name) {
            Schema::table(
                $name,
                fn (Blueprint $table) =>
                    $table->dropColumn('sla_policy_snapshot')
            );
        }

        Schema::dropIfExists('service_ticket_numbers');
        Schema::dropIfExists('service_ticket_sequences');
        Schema::dropIfExists('service_sla_policies');
    }
};