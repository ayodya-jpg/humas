
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('service_contacts', function (Blueprint $table) {

            $table->id();

            $table->string('service_key', 80)->unique();

            $table->string('service_label', 150);

            $table->string('service_group', 50);

            $table->string('pic_name', 150);

            $table->string('phone', 30)->nullable();

            $table->string('email', 255)->nullable();

            $table->boolean('is_active')->default(false);

            $table->foreignId('updated_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamps();

        });

        $contacts = [
            [
                'merchandise',
                'Merchandise',
                'sekpim',
                'Admin SEKPiM',
                null,
            ],
            [
                'humas_general',
                'Kontak Umum HUMAS',
                'humas',
                'Admin HUMAS',
                null,
            ],
            [
                'humas_instagram',
                'Request Design Instagram',
                'humas',
                'Naya',
                '6285230251932',
            ],
            [
                'humas_documentation',
                'Dokumentasi',
                'humas',
                'PIC Dokumentasi',
                null,
            ],
            [
                'humas_website',
                'Publikasi Website',
                'humas',
                'Cahya',
                '6281334323355',
            ],
            [
                'humas_media',
                'Publikasi Media Massa',
                'humas',
                'PIC Media Massa',
                null,
            ],
            [
                'humas_youtube',
                'YouTube',
                'humas',
                'Rizky',
                '6281703000403',
            ],
            [
                'humas_reels',
                'Video Reels',
                'humas',
                'PIC Video Reels',
                null,
            ],
            [
                'sekpim_borrow',
                'Peminjaman SEKPiM',
                'sekpim',
                'Admin SEKPiM',
                null,
            ],
            [
                'sekpim_asset_request',
                'Kop, Map & Amplop Tel-U',
                'sekpim',
                'Admin SEKPiM',
                null,
            ],
            [
                'directorate_schedule',
                'Jadwal Direktorat',
                'directorate',
                'Admin SEKPiM',
                null,
            ],
        ];

        foreach ($contacts as $contact) {

            DB::table('service_contacts')->insert([
                'service_key' => $contact[0],
                'service_label' => $contact[1],
                'service_group' => $contact[2],
                'pic_name' => $contact[3],
                'phone' => $contact[4],
                'email' => null,
                'is_active' => $contact[4] !== null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

        }
    }

    public function down(): void
    {
        Schema::dropIfExists('service_contacts');
    }
};
