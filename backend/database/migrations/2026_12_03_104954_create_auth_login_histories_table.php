<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create(
            'auth_login_histories',
            function (Blueprint $table) {

                $table->id();

                $table->foreignId('user_id')
                    ->nullable()
                    ->constrained('users')
                    ->nullOnDelete();

                $table->string('name', 255)
                    ->nullable();

                $table->string('username', 100)
                    ->nullable();

                $table->string('role', 50)
                    ->nullable();

                $table->string('event', 20);

                $table->string('status', 20);

                $table->unsignedSmallInteger('http_status');

                $table->string('ip_address', 45)
                    ->nullable();

                $table->string('user_agent', 500)
                    ->nullable();

                $table->timestamp('created_at')
                    ->useCurrent();

                $table->index([
                    'user_id',
                    'created_at',
                ]);

                $table->index([
                    'status',
                    'created_at',
                ]);

                $table->index('created_at');

            }
        );
    }

    public function down(): void
    {
        Schema::dropIfExists(
            'auth_login_histories'
        );
    }
};
