<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

\Illuminate\Support\Facades\Artisan::command('humas:sla-reminders', function () {
    app(\App\Services\ServiceSlaTargets::class)->sync();
    $this->info('Reminder SLA diperbarui.');
})->purpose('Memperbarui reminder SLA layanan');

\Illuminate\Support\Facades\Schedule::command('humas:sla-reminders')
    ->everyFiveMinutes()->withoutOverlapping();

