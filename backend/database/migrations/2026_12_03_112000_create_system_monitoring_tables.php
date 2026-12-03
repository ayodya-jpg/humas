<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('online_devices', function (Blueprint $table) {

            $table->foreignId('token_id')
                ->primary()
                ->constrained('personal_access_tokens')
                ->cascadeOnDelete();

            $table->string('ip_address', 45)->nullable();

            $table->string('user_agent', 500)->nullable();

            $table->timestamp('last_seen_at')->index();

        });

        Schema::create('system_action_logs', function (Blueprint $table) {

            $table->id();

            $table->unsignedBigInteger('actor_id')->nullable();

            $table->string('actor_name', 255);

            $table->string('actor_username', 100)->nullable();

            $table->string('actor_role', 50)->nullable();

            $table->string('service', 50);

            $table->string('target_id', 100)->nullable();

            $table->string('target_code', 150)->nullable();

            $table->string('action', 100);

            $table->timestamp('created_at')->useCurrent();

            $table->index(['service', 'target_id']);

            $table->index(['actor_id', 'created_at']);

            $table->index('created_at');

        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_action_logs');

        Schema::dropIfExists('online_devices');
    }
};