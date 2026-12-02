<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create(
            'organizational_units',
            function (Blueprint $table) {
                $table->id();

                $table->string('name', 150)
                    ->unique();

                $table->boolean('is_active')
                    ->default(true);

                $table->timestamps();
            }
        );

        /*
        |--------------------------------------------------------------------------
        | DATA AWAL UNIT
        |--------------------------------------------------------------------------
        |
        | Menggunakan daftar unit yang sebelumnya
        | sudah tersedia pada layanan HUMAS.
        |
        */

        $units = [
            'TEKNIK TELEKOMUNIKASI',
            'TEKNIK ELEKTRO',
            'TEKNIK KOMPUTER',
            'TEKNIK INDUSTRI',
            'SISTEM INFORMASI',
            'TEKNIK LOGISTIK',
            'INFORMATIKA',
            'TEKNOLOGI INFORMASI',
            'REKAYASA PERANGKAT LUNAK',
            'SAINS DATA',
            'DIGITAL BISNIS',
            'KEMAHASISWAAN',
            'AKADEMIK',
            'KEUANGAN',
            'LOGISTIK',
            'PUTI',
            'ADMISI',
            'LPPM',
            'LABORATORIUM, PUSAT BAHASA & PERPUSTAKAAN',
            'SDM',
            'SPMP',
        ];

        $now = now();

        $records = array_map(
            fn ($unit) => [
                'name' => $unit,
                'is_active' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            $units
        );

        DB::table('organizational_units')
            ->insert($records);
    }

    public function down(): void
    {
        Schema::dropIfExists(
            'organizational_units'
        );
    }
};
