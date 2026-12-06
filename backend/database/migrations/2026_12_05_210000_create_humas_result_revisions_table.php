<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('humas_result_revisions', function (Blueprint $table) {
            $table->id();

            $table->foreignId('humas_service_request_id')
                ->constrained('humas_service_requests')
                ->cascadeOnDelete();

            $table->unsignedInteger('revision_number');
            $table->unsignedBigInteger('requested_by');
            $table->unsignedBigInteger('resolved_by')->nullable();

            $table->text('revision_note');

            $table->text('previous_result_link')->nullable();
            $table->string('previous_result_file_path')->nullable();
            $table->string('previous_result_file_name')->nullable();
            $table->text('previous_result_note')->nullable();

            $table->text('result_link')->nullable();
            $table->string('result_file_path')->nullable();
            $table->string('result_file_name')->nullable();
            $table->text('result_note')->nullable();

            $table->timestamp('requested_at');
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();

            $table->unique([
                'humas_service_request_id',
                'revision_number',
            ], 'humas_revision_unique');

            $table->index([
                'humas_service_request_id',
                'resolved_at',
            ], 'humas_revision_pending_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('humas_result_revisions');
    }
};