<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('handover_evidence_path')
                ->nullable();

            $table->string('handover_evidence_name')
                ->nullable();

            $table->string('handover_evidence_mime')
                ->nullable();

            $table->unsignedBigInteger(
                'handover_evidence_uploaded_by'
            )->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn([
                'handover_evidence_path',
                'handover_evidence_name',
                'handover_evidence_mime',
                'handover_evidence_uploaded_by',
            ]);
        });
    }
};