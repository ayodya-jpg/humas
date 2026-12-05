<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('calendar_contents', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->date('event_date')->index();
            $table->date('event_end_date');
            $table->boolean('all_day')->default(true);
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();
            $table->string('requester_unit')->nullable();
            $table->string('pic_name')->nullable();
            $table->text('description')->nullable();
            $table->text('evidence_link')->nullable();
            $table->unsignedBigInteger('created_by');
            $table->unsignedBigInteger('updated_by');
            $table->timestamps();
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('calendar_contents');
    }
};
