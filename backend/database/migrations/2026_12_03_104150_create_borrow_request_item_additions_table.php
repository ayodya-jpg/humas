<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create(
            'borrow_request_item_additions',
            function (Blueprint $table) {

                $table->id();

                $table->foreignId('borrow_request_id')
                    ->constrained('borrow_requests')
                    ->cascadeOnDelete();

                $table->foreignId('product_id')
                    ->nullable()
                    ->constrained('products')
                    ->nullOnDelete();

                $table->foreignId('added_by')
                    ->nullable()
                    ->constrained('users')
                    ->nullOnDelete();

                $table->string('product_name');

                $table->string('admin_name');

                $table->unsignedInteger('quantity_before');

                $table->unsignedInteger('quantity_added');

                $table->unsignedInteger('quantity_after');

                $table->string('status_at_addition', 30);

                $table->unsignedInteger('stock_before');

                $table->unsignedInteger('stock_after');

                $table->text('reason');

                $table->string('evidence_path')
                    ->nullable();

                $table->string('evidence_name')
                    ->nullable();

                $table->uuid('operation_key')->unique();

                $table->timestamps();

            }
        );
    }

    public function down(): void
    {
        Schema::dropIfExists(
            'borrow_request_item_additions'
        );
    }
};
