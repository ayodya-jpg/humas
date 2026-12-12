<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class AnnualServiceTicket
{
    public const PREFIXES = [
        'merchandise' => 'MER',
        'humas' => 'LIP',
        'borrowing' => 'BRW',
        'asset_request' => 'REQ',
        'schedule_request' => 'JAD',
    ];

    public function issue(
        string $service,
        ?CarbonImmutable $at = null
    ): string {
        if (!isset(self::PREFIXES[$service])) {
            throw new \InvalidArgumentException(
                'Layanan nomor tiket tidak dikenal.'
            );
        }

        $at = ($at ?? CarbonImmutable::now())
            ->setTimezone('Asia/Jakarta');

        return DB::transaction(function () use ($service, $at) {
            DB::table('service_ticket_sequences')
                ->insertOrIgnore([
                    'year' => $at->year,
                    'last_number' => 0,
                ]);

            $sequence = DB::table('service_ticket_sequences')
                ->where('year', $at->year)
                ->lockForUpdate()
                ->first();

            $number = (int) $sequence->last_number + 1;

            $code =
                self::PREFIXES[$service] . '-' .
                $at->format('dmY') . '-' .
                str_pad(
                    (string) $number,
                    5,
                    '0',
                    STR_PAD_LEFT
                );

            DB::table('service_ticket_numbers')->insert([
                'year' => $at->year,
                'number' => $number,
                'service' => $service,
                'code' => $code,
                'created_at' => now(),
            ]);

            DB::table('service_ticket_sequences')
                ->where('year', $at->year)
                ->update(['last_number' => $number]);

            return $code;
        }, 5);
    }
}