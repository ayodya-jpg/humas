
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private function normalizeName(?string $name): string
    {
        return mb_strtoupper(
            trim(
                preg_replace(
                    '/\s+/u',
                    ' ',
                    $name ?? ''
                )
            ),
            'UTF-8'
        );
    }

    public function up(): void
    {
        $tables = [
            'orders',
            'humas_service_requests',
        ];

        foreach ($tables as $tableName) {

            Schema::table(
                $tableName,
                function (Blueprint $table) {

                    $table->foreignId('unit_id')
                        ->nullable()
                        ->after('user_id')
                        ->constrained('organizational_units')
                        ->restrictOnDelete();

                }
            );

        }

        /*
        |--------------------------------------------------------------------------
        | HUBUNGKAN DATA UNIT HISTORIS
        |--------------------------------------------------------------------------
        |
        | Pencocokan hanya berdasarkan nama unit.
        | Nama historis tidak diubah.
        | Tidak menggunakan unit profil pengguna saat ini.
        |
        */

        $unitMap = DB::table('organizational_units')
            ->select('id', 'name')
            ->get()
            ->groupBy(
                fn ($unit) =>
                    $this->normalizeName($unit->name)
            );

        foreach ($tables as $tableName) {

            DB::table($tableName)
                ->select('id', 'unit_name')
                ->whereNull('unit_id')
                ->whereNotNull('unit_name')
                ->chunkById(
                    200,
                    function ($requests) use (
                        $tableName,
                        $unitMap
                    ) {

                        foreach ($requests as $request) {

                            $name = $this->normalizeName(
                                $request->unit_name
                            );

                            if (
                                $name === '' ||
                                $name === 'LAINNYA'
                            ) {
                                continue;
                            }

                            $matches = $unitMap->get($name);

                            if (
                                !$matches ||
                                $matches->count() !== 1
                            ) {
                                continue;
                            }

                            DB::table($tableName)
                                ->where('id', $request->id)
                                ->whereNull('unit_id')
                                ->update([
                                    'unit_id' =>
                                        $matches->first()->id,
                                ]);

                        }

                    }
                );

        }
    }

    public function down(): void
    {
        foreach ([
            'orders',
            'humas_service_requests',
        ] as $tableName) {

            Schema::table(
                $tableName,
                function (Blueprint $table) {

                    $table->dropForeign(['unit_id']);

                    $table->dropColumn('unit_id');

                }
            );

        }
    }
};
