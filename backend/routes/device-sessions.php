<?php

use App\Http\Controllers\Api\DeviceSessionController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Device Sessions
|--------------------------------------------------------------------------
|
| Semua pengguna yang sudah login dapat mengakses
| perangkatnya sendiri.
|
| Hak akses terhadap perangkat pengguna lain
| diperiksa melalui DeviceSessionController.
|
*/

Route::middleware('auth:sanctum')
    ->prefix('monitoring')
    ->group(function (): void {

        Route::get(
            '/device-sessions',
            [
                DeviceSessionController::class,
                'index',
            ]
        )->name(
            'monitoring.devices.index'
        );

        Route::delete(
            '/device-sessions/{id}',
            [
                DeviceSessionController::class,
                'destroy',
            ]
        )
            ->whereNumber('id')
            ->name(
                'monitoring.devices.destroy'
            );
    });