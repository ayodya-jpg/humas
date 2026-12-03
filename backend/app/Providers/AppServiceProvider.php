<?php

namespace App\Providers;

use App\Services\DashboardExcelService;
use App\Services\VerifiedDashboardExcelService;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /*
    |--------------------------------------------------------------------------
    | REGISTER SERVICES
    |--------------------------------------------------------------------------
    */

    public function register(): void
    {
        /*
         * Semua export Dashboard menggunakan
         * generator Excel yang sudah divalidasi.
         *
         * Tidak mengubah format maupun isi
         * sheet laporan yang sudah tersedia.
         */

        $this->app->bind(
            DashboardExcelService::class,
            VerifiedDashboardExcelService::class
        );
    }

    /*
    |--------------------------------------------------------------------------
    | BOOT SERVICES
    |--------------------------------------------------------------------------
    */

    public function boot(): void
    {
        /*
         * HUMAS idle session protection.
         *
         * Seluruh token Sanctum harus memiliki
         * batas kedaluwarsa yang valid.
         */

        \Laravel\Sanctum\Sanctum::authenticateAccessTokensUsing(
            static function ($token, bool $isValid): bool {

                return
                    $isValid &&
                    $token->expires_at !== null &&
                    $token->expires_at->isFuture();

            }
        );

        \App\Models\Order::observe(
            \App\Observers\ServiceActionObserver::class
        );

        \App\Models\HumasServiceRequest::observe(
            \App\Observers\ServiceActionObserver::class
        );

        \App\Models\BorrowRequest::observe(
            \App\Observers\ServiceActionObserver::class
        );

        \App\Models\EventScheduleRequest::observe(
            \App\Observers\ServiceActionObserver::class
        );
        // Tidak ada konversi WebP/PDF tambahan.
    }
}
