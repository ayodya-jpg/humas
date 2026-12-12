<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BorrowRequestController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\EventScheduleController;
use App\Http\Controllers\Api\EventScheduleRequestController;
use App\Http\Controllers\Api\HumasServiceRequestController;
use App\Http\Controllers\Api\HumasSettingController;
use App\Http\Controllers\Api\IntegratedCalendarController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\UserCalendarAvailabilityController;
use App\Http\Controllers\Api\OrganizationalUnitController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| PUBLIC
|--------------------------------------------------------------------------
|
| Endpoint publik yang dapat diakses tanpa login.
|
*/

/*
|--------------------------------------------------------------------------
| LOGIN
|--------------------------------------------------------------------------
|
| Middleware login.attempts:
|
| - Membatasi percobaan login gagal.
| - Membatasi percobaan berdasarkan username + IP.
| - Membatasi total percobaan gagal berdasarkan IP.
| - Mengembalikan HTTP 429 ketika batas terlampaui.
|
| Middleware harus terdaftar di bootstrap/app.php.
|
*/

Route::get('/calendar/public', [
    \App\Http\Controllers\Api\CalendarAudienceController::class,
    'publicEvents',
]);

Route::post('/admin/login', [
    AuthController::class,
    'login',
])->middleware('login.attempts');

/*
|--------------------------------------------------------------------------
| KALENDER PUBLIK
|--------------------------------------------------------------------------
*/

Route::get('/event-schedules/public', [
    EventScheduleController::class,
    'publicIndex',
]);

/*
|--------------------------------------------------------------------------
| AUTHENTICATED
|--------------------------------------------------------------------------
|
| Seluruh endpoint dalam grup ini memerlukan
| token Laravel Sanctum yang valid.
|
*/

Route::middleware(['auth:sanctum', \App\Http\Middleware\ConfirmLateServiceAction::class])->group(function (): void {
    Route::get('/sla/settings', [\App\Http\Controllers\Api\ServiceSlaTargetController::class, 'index'])->middleware('permission:sla.settings.manage');
    Route::put('/sla/settings', [\App\Http\Controllers\Api\ServiceSlaTargetController::class, 'update'])->middleware('permission:sla.settings.manage');
    Route::get('/sla/notifications', [\App\Http\Controllers\Api\ServiceSlaTargetController::class, 'notifications']);
    Route::get('/dashboard/overview', [DashboardController::class, 'overview']);

    Route::put('/account/password', [
        \App\Http\Controllers\Api\AccountPasswordController::class,
        'update',
    ])->middleware('throttle:6,1');

    Route::get('/humas-service-requests/{id}/result-revisions', [
        \App\Http\Controllers\Api\HumasResultRevisionController::class,
        'index',
    ])->whereNumber('id');

    Route::post('/humas-service-requests/{id}/result-revisions', [
        \App\Http\Controllers\Api\HumasResultRevisionController::class,
        'store',
    ])->whereNumber('id')
        ->middleware('permission:request.history.view');

    Route::post('/humas-service-requests/{id}/result-revisions/{revisionId}/resolve', [
        \App\Http\Controllers\Api\HumasResultRevisionController::class,
        'resolve',
    ])->whereNumber('id')
        ->whereNumber('revisionId')
        ->middleware('permission:approval.humas.process');

    Route::get('/humas-service-requests/{id}/result-revisions/{revisionId}/file/{version}', [
        \App\Http\Controllers\Api\HumasResultRevisionController::class,
        'download',
    ])->whereNumber('id')
        ->whereNumber('revisionId')
        ->whereIn('version', ['previous', 'result']);


    /*
    |--------------------------------------------------------------------------
    | SYSTEM MONITORING
    |--------------------------------------------------------------------------
    */

    Route::post('/monitoring/heartbeat', [
        \App\Http\Controllers\Api\SystemMonitoringController::class,
        'heartbeat',
    ]);

    Route::get('/admin/online-devices', [
        \App\Http\Controllers\Api\SystemMonitoringController::class,
        'onlineDevices',
    ]);

    Route::get('/admin/action-history/export', [
        \App\Http\Controllers\Api\ActivityHistoryExportController::class,
        'download',
    ])->middleware(
        'permission:monitoring.actions.view'
    );

    Route::get('/admin/action-history', [
        \App\Http\Controllers\Api\SystemMonitoringController::class,
        'actionHistory',
    ])->middleware('permission:monitoring.actions.view');

    Route::get('/monitoring/request-history/{service}/{id}', [
        \App\Http\Controllers\Api\SystemMonitoringController::class,
        'requestHistory',
    ])->whereNumber('id');

    /*
    |--------------------------------------------------------------------------
    | MASTER DATA UNIT / PROGRAM STUDI
    |--------------------------------------------------------------------------
    |
    | Daftar unit aktif dapat diakses oleh seluruh
    | pengguna yang telah login.
    |
    | Tambah, edit, dan pengaturan status unit
    | hanya dapat dilakukan oleh Superadmin.
    |
    */

    Route::get('/organizational-units', [
        OrganizationalUnitController::class,
        'index',
    ]);

    Route::prefix('admin')->group(function (): void {

        Route::get('/organizational-units', [
            OrganizationalUnitController::class,
            'adminIndex',
        ]);

        Route::get('/organizational-units/sync-users', [
            OrganizationalUnitController::class,
            'previewUserSync',
        ]);

        Route::post('/organizational-units/sync-users', [
            OrganizationalUnitController::class,
            'applyUserSync',
        ])
            ->middleware('role:superadmin');

        Route::post('/organizational-units', [
            OrganizationalUnitController::class,
            'store',
        ])
            ->middleware('permission:units.manage');

        Route::get('/organizational-units/{unit}', [
            OrganizationalUnitController::class,
            'show',
        ])->whereNumber('unit');

        Route::put('/organizational-units/{unit}', [
            OrganizationalUnitController::class,
            'update',
        ])->whereNumber('unit')
            ->middleware('permission:units.manage');

        Route::patch('/organizational-units/{unit}/status', [
            OrganizationalUnitController::class,
            'updateStatus',
        ])->whereNumber('unit')
            ->middleware('permission:units.manage');

    });


    /*
    |--------------------------------------------------------------------------
    | AUTH
    |--------------------------------------------------------------------------
    */


Route::get('/admin/me', [
        AuthController::class,
        'me',
    ]);

    Route::post('/admin/logout', [
        AuthController::class,
        'logout',
    ]);

    /*
    |--------------------------------------------------------------------------
    | DASHBOARD
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:dashboard.view')
        ->group(function (): void {

            Route::get('/dashboard/analytics', [
                DashboardController::class,
                'analytics',
            ]);



            Route::get('/dashboard/sla', [
                DashboardController::class,
                'slaReport',
            ])->middleware(
                'permission:dashboard.sla.view'
            );

            Route::get('/dashboard/sla/export', [
                DashboardController::class,
                'exportSla',
            ])->middleware(
                'permission:dashboard.sla.export'
            );
        });

    /*
    |--------------------------------------------------------------------------
    | KALENDER KEGIATAN TERINTEGRASI
    |--------------------------------------------------------------------------
    */

    Route::get('/integrated-calendar/events', [
        IntegratedCalendarController::class,
        'index',
    ]);

    /*
    |--------------------------------------------------------------------------
    | JADWAL DIREKTORAT - KALENDER
    |--------------------------------------------------------------------------
    */

    Route::get('/calendar-content', [\App\Http\Controllers\Api\CalendarContentController::class, 'index']);
    Route::get('/calendar-content/{id}', [\App\Http\Controllers\Api\CalendarContentController::class, 'show'])->whereNumber('id');
    Route::post('/calendar-content', [\App\Http\Controllers\Api\CalendarContentController::class, 'store']);
    Route::put('/calendar-content/{id}', [\App\Http\Controllers\Api\CalendarContentController::class, 'update'])->whereNumber('id');
    Route::get('/calendar/export', [\App\Http\Controllers\Api\CalendarExportController::class, 'download']);

    Route::get('/event-schedules', [
        EventScheduleController::class,
        'index',
    ]);

    Route::get('/event-schedules/activity', [
        EventScheduleController::class,
        'activity',
    ]);

    Route::get('/event-schedules/{eventSchedule}', [
        EventScheduleController::class,
        'show',
    ])->whereNumber('eventSchedule');

    Route::post('/event-schedules', [
        EventScheduleController::class,
        'store',
    ])->middleware('permission:schedule.manage');

    Route::put('/event-schedules/{eventSchedule}', [
        EventScheduleController::class,
        'update',
    ])->whereNumber('eventSchedule')
        ->middleware('permission:schedule.manage');

    Route::patch('/event-schedules/{eventSchedule}', [
        EventScheduleController::class,
        'update',
    ])->whereNumber('eventSchedule')
        ->middleware('permission:schedule.manage');

    Route::delete('/event-schedules/{eventSchedule}', [
        EventScheduleController::class,
        'destroy',
    ])->whereNumber('eventSchedule')
        ->middleware('permission:schedule.manage');

    Route::get('/integrated-calendar/user-events', [
        UserCalendarAvailabilityController::class,
        'index',
    ]);

    /*
    |--------------------------------------------------------------------------
    | REQUEST JADWAL DIREKTORAT
    |--------------------------------------------------------------------------
    */

    Route::get('/my-event-schedule-requests', [
        EventScheduleRequestController::class,
        'myRequests',
    ]);

    Route::get('/event-schedule-requests', [
        EventScheduleRequestController::class,
        'index',
    ]);

    Route::post('/event-schedule-requests', [
        EventScheduleRequestController::class,
        'store',
    ]);

    Route::get('/event-schedule-requests/{scheduleRequest}', [
        EventScheduleRequestController::class,
        'show',
    ])->whereNumber('scheduleRequest');

    Route::put('/event-schedule-requests/{scheduleRequest}', [
        EventScheduleRequestController::class,
        'update',
    ])->whereNumber('scheduleRequest')
            ->middleware('permission:approval.directorate.process');

    Route::patch('/event-schedule-requests/{scheduleRequest}', [
        EventScheduleRequestController::class,
        'update',
    ])->whereNumber('scheduleRequest')
            ->middleware('permission:approval.directorate.process');

    Route::put('/event-schedule-requests/{scheduleRequest}/approve', [
        EventScheduleRequestController::class,
        'approve',
    ])->whereNumber('scheduleRequest')
            ->middleware('permission:approval.directorate.process');

    Route::put('/event-schedule-requests/{scheduleRequest}/reject', [
        EventScheduleRequestController::class,
        'reject',
    ])->whereNumber('scheduleRequest')
            ->middleware('permission:approval.directorate.process');

    /*
    |--------------------------------------------------------------------------
    | PENGATURAN LAYANAN
    |--------------------------------------------------------------------------
    */

    Route::get('/service-contacts', [
        \App\Http\Controllers\Api\ServiceContactController::class,
        'index',
    ]);

    Route::get('/admin/service-contacts', [
        \App\Http\Controllers\Api\ServiceContactController::class,
        'adminIndex',
    ]);

    Route::put('/admin/service-contacts/{contact}', [
        \App\Http\Controllers\Api\ServiceContactController::class,
        'update',
    ])->whereNumber('contact')
            ->middleware('permission:settings.contacts.manage');

    Route::get('/dashboard/attach-link', [
        \App\Http\Controllers\Api\DashboardAttachController::class,
        'show',
    ]);

    Route::put('/humas-settings/dashboard-attach', [
        \App\Http\Controllers\Api\DashboardAttachController::class,
        'update',
    ])->middleware('permission:settings.services.manage');

    Route::get('/dashboard/export', [DashboardController::class, 'export']);

    Route::get('/sla/rules', [
        \App\Http\Controllers\Api\UserSlaRulesController::class,
        'index',
    ]);

    Route::get('/calendar/audience-settings', [
        \App\Http\Controllers\Api\CalendarAudienceController::class,
        'settings',
    ]);

    Route::put('/calendar/audience-settings', [
        \App\Http\Controllers\Api\CalendarAudienceController::class,
        'update',
    ]);

    Route::get('/calendar/activity-privacy', [
        \App\Http\Controllers\Api\CalendarActivityPrivacyController::class,
        'index',
    ]);

    Route::get('/calendar/activity-privacy/{type}/{id}', [
        \App\Http\Controllers\Api\CalendarActivityPrivacyController::class,
        'show',
    ])->whereNumber('id');

    Route::put('/calendar/activity-privacy/{type}/{id}', [
        \App\Http\Controllers\Api\CalendarActivityPrivacyController::class,
        'update',
    ])->whereNumber('id');

    Route::get('/humas-settings', [
        HumasSettingController::class,
        'show',
    ]);

    Route::put('/humas-settings/service', [
        HumasSettingController::class,
        'updateService',
    ])
            ->middleware('permission:settings.services.manage');

    Route::put('/humas-settings/submission-rule', [
        HumasSettingController::class,
        'updateSubmissionRule',
    ])
            ->middleware('permission:settings.rules.manage');

    /*
    |--------------------------------------------------------------------------
    | KATEGORI - READ
    |--------------------------------------------------------------------------
    */

    Route::middleware(
        'permission:categories.view,categories.manage,products.manage,request.merchandise.create,request.borrowing.create'
    )->group(function (): void {

        Route::get('/categories', [
            CategoryController::class,
            'index',
        ]);

        Route::get('/categories/{category}', [
            CategoryController::class,
            'show',
        ])->whereNumber('category');
    });

    /*
    |--------------------------------------------------------------------------
    | PRODUK - READ
    |--------------------------------------------------------------------------
    */

    Route::middleware(
        'permission:products.view,products.manage,request.merchandise.create,request.borrowing.create'
    )->group(function (): void {

        Route::get('/products', [
            ProductController::class,
            'index',
        ]);

        Route::get('/products/{product}', [
            ProductController::class,
            'show',
        ])->whereNumber('product');
    });

    /*
    |--------------------------------------------------------------------------
    | RIWAYAT PENGAJUAN PRIBADI
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:request.history.view')
        ->group(function (): void {

            Route::get('/my-orders', [
                OrderController::class,
                'myOrders',
            ]);

            Route::get('/my-humas-service-requests', [
                HumasServiceRequestController::class,
                'myHumasServiceRequests',
            ]);

            Route::get('/my-borrow-requests', [
                BorrowRequestController::class,
                'myBorrowRequests',
            ]);
        });

    /*
    |--------------------------------------------------------------------------
    | MERCHANDISE - PENGAJUAN DAN REVISI USER
    |--------------------------------------------------------------------------
    |
    | Pengajuan baru dan pengiriman ulang revisi merupakan
    | tindakan pemohon, bukan tindakan approval admin.
    |
    | Method resubmit() pada OrderController tetap memastikan:
    | 1. Pengajuan adalah milik user yang login.
    | 2. Status pengajuan adalah "revision".
    | 3. Data dan barang yang dipilih valid.
    |
    */

    Route::middleware('permission:request.merchandise.create')
        ->group(function (): void {

            Route::post('/orders', [
                OrderController::class,
                'store',
            ]);

            Route::post('/orders/{id}/resubmit', [
                OrderController::class,
                'resubmit',
            ])->whereNumber('id');
        });

    /*
    |--------------------------------------------------------------------------
    | MERCHANDISE - DETAIL
    |--------------------------------------------------------------------------
    */

    Route::middleware(
        'permission:request.history.view,approval.merchandise.view'
    )->group(function (): void {

        Route::get('/orders/{id}', [
            OrderController::class,
            'show',
        ])->whereNumber('id');

        Route::get('/orders/{id}/handover-evidence', [
            OrderController::class,
            'downloadHandover',
        ])->whereNumber('id');
    });

    /*
    |--------------------------------------------------------------------------
    | MERCHANDISE - APPROVAL READ
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:approval.merchandise.view')
        ->group(function (): void {

            Route::get('/orders', [
                OrderController::class,
                'index',
            ]);
        });

    /*
    |--------------------------------------------------------------------------
    | MERCHANDISE - APPROVAL PROCESS
    |--------------------------------------------------------------------------
    |
    | Hanya admin yang memiliki permission proses approval.
    | Resubmit sengaja TIDAK ditempatkan di sini.
    |
    */

    Route::middleware('permission:approval.merchandise.process')
        ->group(function (): void {

            Route::put('/orders/{id}/approve', [
                OrderController::class,
                'approve',
            ])->whereNumber('id');

            Route::put('/orders/{id}/revision', [
                OrderController::class,
                'revision',
            ])->whereNumber('id');

            Route::put('/orders/{id}/reject', [
                OrderController::class,
                'reject',
            ])->whereNumber('id');


            Route::put('/orders/{id}/complete', [
                OrderController::class,
                'complete',
            ])->whereNumber('id');
        });

    /*
    |--------------------------------------------------------------------------
    | HUMAS - STORE
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:request.humas.create')
        ->group(function (): void {

            Route::post('/humas-service-requests', [
                HumasServiceRequestController::class,
                'store',
            ]);
        });

    /*
    |--------------------------------------------------------------------------
    | HUMAS - DETAIL
    |--------------------------------------------------------------------------
    */

    Route::middleware(
        'permission:request.history.view,approval.humas.view'
    )->group(function (): void {

        Route::get('/humas-service-requests/{id}', [
            HumasServiceRequestController::class,
            'show',
        ])->whereNumber('id');
    });

    /*
    |--------------------------------------------------------------------------
    | HUMAS - APPROVAL READ
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:approval.humas.view')
        ->group(function (): void {

            Route::get('/humas-service-requests', [
                HumasServiceRequestController::class,
                'index',
            ]);
        });

    /*
    |--------------------------------------------------------------------------
    | HUMAS - APPROVAL PROCESS
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:approval.humas.process')
        ->group(function (): void {

            Route::put('/humas-service-requests/{id}/approve', [
                HumasServiceRequestController::class,
                'approve',
            ])->whereNumber('id');

            Route::put('/humas-service-requests/{id}/reject', [
                HumasServiceRequestController::class,
                'reject',
            ])->whereNumber('id');

            Route::put('/humas-service-requests/{id}/start-work', [
                HumasServiceRequestController::class,
                'startWork',
            ])->whereNumber('id');

            Route::put('/humas-service-requests/{id}/complete', [
                HumasServiceRequestController::class,
                'complete',
            ])->whereNumber('id');
        });

    /*
    |--------------------------------------------------------------------------
    | SEKPiM - STORE
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:request.borrowing.create')
        ->group(function (): void {

            Route::post('/borrow-requests', [
                BorrowRequestController::class,
                'store',
            ]);
        });

    /*
    |--------------------------------------------------------------------------
    | SEKPiM - DETAIL
    |--------------------------------------------------------------------------
    */

    Route::middleware(
        'permission:request.history.view,approval.borrowing.view'
    )->group(function (): void {

        Route::get('/borrow-requests/{id}', [
            BorrowRequestController::class,
            'show',
        ])->whereNumber('id');
    });

    /*
    |--------------------------------------------------------------------------
    | SEKPiM - APPROVAL READ
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:approval.borrowing.view')
        ->group(function (): void {

            Route::get('/borrow-requests', [
                BorrowRequestController::class,
                'index',
            ]);
        });

    /*
    |--------------------------------------------------------------------------
    | SEKPiM - APPROVAL PROCESS
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:approval.borrowing.process')
        ->group(function (): void {

            Route::get('/borrow-requests/{id}/item-additions', [
                BorrowRequestController::class,
                'requestItemAdditions',
            ])->whereNumber('id');

            Route::post('/borrow-requests/{id}/item-additions', [
                BorrowRequestController::class,
                'addRequestItem',
            ])->whereNumber('id');

            Route::get('/borrow-requests/{id}/item-additions/{addition}/evidence', [
                BorrowRequestController::class,
                'downloadItemAdditionEvidence',
            ])->whereNumber(['id', 'addition']);

            Route::put('/borrow-requests/{id}/approve', [
                BorrowRequestController::class,
                'approve',
            ])->whereNumber('id');

            Route::put('/borrow-requests/{id}/reject', [
                BorrowRequestController::class,
                'reject',
            ])->whereNumber('id');

            Route::put('/borrow-requests/{id}/borrowed', [
                BorrowRequestController::class,
                'borrowed',
            ])->whereNumber('id');

            Route::put('/borrow-requests/{id}/returned', [
                BorrowRequestController::class,
                'returned',
            ])->whereNumber('id');


            Route::put('/borrow-requests/{id}/complete', [
                BorrowRequestController::class,
                'complete',
            ])->whereNumber('id');
        });

    /*
    |--------------------------------------------------------------------------
    | PRODUK - MANAGEMENT
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:products.manage')
        ->group(function (): void {

            Route::post('/products', [
                ProductController::class,
                'store',
            ]);

            Route::put('/products/{product}', [
                ProductController::class,
                'update',
            ])->whereNumber('product');

            Route::patch('/products/{product}', [
                ProductController::class,
                'update',
            ])->whereNumber('product');

            Route::delete('/products/{product}', [
                ProductController::class,
                'destroy',
            ])->whereNumber('product');
        });

    /*
    |--------------------------------------------------------------------------
    | KATEGORI - MANAGEMENT
    |--------------------------------------------------------------------------
    */

    Route::middleware('permission:categories.manage')
        ->group(function (): void {

            Route::post('/categories', [
                CategoryController::class,
                'store',
            ]);

            Route::put('/categories/{category}', [
                CategoryController::class,
                'update',
            ])->whereNumber('category');

            Route::patch('/categories/{category}', [
                CategoryController::class,
                'update',
            ])->whereNumber('category');

            Route::delete('/categories/{category}', [
                CategoryController::class,
                'destroy',
            ])->whereNumber('category');
        });

    /*
    |--------------------------------------------------------------------------
    | USER MANAGEMENT
    |--------------------------------------------------------------------------
    |
    | Pengelolaan akun tetap menggunakan
    | permission users.view dan users.manage.
    |
    | Pemeriksaan Superadmin untuk operasi sensitif
    | harus tetap dilakukan oleh UserController.
    |
    */

    Route::prefix('admin')->group(function (): void {

        Route::get('/users/permissions', [
            UserController::class,
            'permissions',
        ])->middleware(
            'permission:users.create,users.update,users.permissions.manage'
        );

        Route::get('/users', [
            UserController::class,
            'index',
        ])->middleware('permission:users.view,users.manage');

        Route::post('/users', [
            UserController::class,
            'store',
        ])->middleware('permission:users.create');

        Route::get('/users/{user}', [
            UserController::class,
            'show',
        ])
            ->whereNumber('user')
            ->middleware('permission:users.view,users.manage');

        Route::put('/users/{user}', [
            UserController::class,
            'update',
        ])
            ->whereNumber('user')
            ->middleware(
                'permission:users.update,users.permissions.manage'
            );

        Route::patch('/users/{user}', [
            UserController::class,
            'update',
        ])
            ->whereNumber('user')
            ->middleware(
                'permission:users.update,users.permissions.manage'
            );

        Route::delete('/users/{user}', [
            UserController::class,
            'destroy',
        ])
            ->whereNumber('user')
            ->middleware('permission:users.delete');
    });
});


/*
|--------------------------------------------------------------------------
| Device Sessions
|--------------------------------------------------------------------------
*/

require __DIR__ . '/device-sessions.php';
