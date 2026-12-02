
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /*
    |--------------------------------------------------------------------------
    | Menambahkan Unit / Program Studi
    |--------------------------------------------------------------------------
    */

    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {

            $table->string('unit_name', 255)
                ->nullable()
                ->after('pic_phone');

            $table->index(
                'unit_name',
                'orders_unit_name_index'
            );

        });
    }

    /*
    |--------------------------------------------------------------------------
    | Rollback Migration
    |--------------------------------------------------------------------------
    */

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {

            $table->dropIndex(
                'orders_unit_name_index'
            );

            $table->dropColumn('unit_name');

        });
    }
};
