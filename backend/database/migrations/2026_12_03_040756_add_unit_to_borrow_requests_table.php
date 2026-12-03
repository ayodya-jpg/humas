
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table(
            'borrow_requests',
            function (Blueprint $table) {

                $table->foreignId('unit_id')
                    ->nullable()
                    ->after('user_id')
                    ->constrained('organizational_units')
                    ->restrictOnDelete();

                $table->string('unit_name', 150)
                    ->nullable()
                    ->after('unit_id');

            }
        );
    }

    public function down(): void
    {
        Schema::table(
            'borrow_requests',
            function (Blueprint $table) {

                $table->dropForeign(['unit_id']);

                $table->dropColumn([
                    'unit_id',
                    'unit_name',
                ]);

            }
        );
    }
};
