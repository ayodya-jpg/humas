
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /*
    |--------------------------------------------------------------------------
    | NORMALISASI NAMA UNIT
    |--------------------------------------------------------------------------
    */

    private function normalizeUnitName(
        ?string $name
    ): string {
        return mb_strtoupper(
            trim(
                preg_replace(
                    '/\s+/u',
                    ' ',
                    $name ?? ''
                ) ?? ''
            ),
            'UTF-8'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | TAMBAHKAN RELASI MASTER UNIT
    |--------------------------------------------------------------------------
    */

    public function up(): void
    {
        Schema::table(
            'account_profiles',
            function (Blueprint $table) {

                $table->foreignId('unit_id')
                    ->nullable()
                    ->after('user_id')
                    ->constrained('organizational_units')
                    ->restrictOnDelete();

            }
        );

        /*
        |--------------------------------------------------------------------------
        | AMBIL MASTER DATA UNIT
        |--------------------------------------------------------------------------
        */

        $units = DB::table('organizational_units')
            ->select([
                'id',
                'name',
            ])
            ->get()
            ->keyBy(
                fn ($unit) =>
                    $this->normalizeUnitName(
                        $unit->name
                    )
            );

        /*
        |--------------------------------------------------------------------------
        | HUBUNGKAN PROFIL PENGGUNA LAMA
        |--------------------------------------------------------------------------
        |
        | Nama unit lama dicocokkan dengan master unit.
        |
        | Perbedaan huruf kapital dan spasi
        | tidak memengaruhi pencocokan.
        |
        | Apabila tidak ditemukan, nama unit lama
        | tetap dipertahankan dan unit_id tetap null.
        |
        */

        DB::table('account_profiles')
            ->select([
                'user_id',
                'unit_name',
            ])
            ->whereNull('unit_id')
            ->whereNotNull('unit_name')
            ->chunkById(
                200,
                function ($profiles) use ($units) {

                    foreach ($profiles as $profile) {

                        $normalizedName =
                            $this->normalizeUnitName(
                                $profile->unit_name
                            );

                        if ($normalizedName === '') {
                            continue;
                        }

                        $unit = $units->get(
                            $normalizedName
                        );

                        if (!$unit) {
                            continue;
                        }

                        DB::table('account_profiles')
                            ->where(
                                'user_id',
                                $profile->user_id
                            )
                            ->whereNull('unit_id')
                            ->update([
                                'unit_id' => $unit->id,
                            ]);
                    }
                },
                'user_id'
            );
    }

    /*
    |--------------------------------------------------------------------------
    | ROLLBACK
    |--------------------------------------------------------------------------
    */

    public function down(): void
    {
        Schema::table(
            'account_profiles',
            function (Blueprint $table) {

                $table->dropForeign([
                    'unit_id',
                ]);

                $table->dropColumn(
                    'unit_id'
                );

            }
        );
    }
};
