
const DAY_MS = 86400000;

const WIB_FORMATTER = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/*
|--------------------------------------------------------------------------
| TANGGAL WIB
|--------------------------------------------------------------------------
*/

export function getTodayWib(now = new Date()) {
    const parts = Object.fromEntries(
        WIB_FORMATTER.formatToParts(now).map(
            ({ type, value }) => [type, value]
        )
    );

    return `${parts.year}-${parts.month}-${parts.day}`;
}

function parseCalendarDate(value) {
    const date = String(value ?? '').slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return null;
    }

    const time = Date.parse(`${date}T00:00:00Z`);

    return Number.isFinite(time) &&
        new Date(time).toISOString().slice(0, 10) === date
        ? time
        : null;
}

export function formatReturnDate(value) {
    const time = parseCalendarDate(value);

    return time === null
        ? '-'
        : new Date(time).toLocaleDateString('id-ID', {
            timeZone: 'UTC',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
}

export function getDaysRemaining(
    date,
    now = new Date()
) {
    const target = parseCalendarDate(date);

    const today = parseCalendarDate(
        getTodayWib(now)
    );

    return target === null || today === null
        ? null
        : (target - today) / DAY_MS;
}

/*
|--------------------------------------------------------------------------
| KONFIGURASI SELURUH LAYANAN
|--------------------------------------------------------------------------
*/

const CONFIG = {

    merchandise_pickup: [
        'Pengambilan Merchandise',
        'Tanggal Pengambilan',
        'bi-gift-fill',
        'pickup',
    ],

    borrowing_pickup: [
        'Pengambilan Barang Peminjaman',
        'Tanggal Pengambilan',
        'bi-box-arrow-up-right',
        'pickup',
    ],

    borrowing_return: [
        'Pengembalian Barang',
        'Batas Pengembalian',
        'bi-box-arrow-in-down-left',
        'return',
    ],

    asset_pickup: [
        'Pengambilan Request Kop, Amplop & Map',
        'Tanggal Pengambilan',
        'bi-folder-fill',
        'pickup',
    ],

    humas_event: [
        'Kegiatan HUMAS',
        'Tanggal Kegiatan',
        'bi-camera-reels-fill',
        'followup',
    ],

    directorate_event: [
        'Agenda Direktorat',
        'Tanggal Agenda',
        'bi-calendar-event-fill',
        'event',
    ],

};

/*
|--------------------------------------------------------------------------
| PERHITUNGAN REMINDER
|--------------------------------------------------------------------------
*/

export function getReminderInfo(
    reminderType,
    date,
    now = new Date()
) {

    const config = CONFIG[reminderType];

    if (!config) {
        return null;
    }

    const [
        name,
        dateFieldLabel,
        icon,
        mode,
    ] = config;

    const daysRemaining = getDaysRemaining(
        date,
        now
    );

    const base = {
        reminderType,
        daysRemaining,
        dueDateLabel: formatReturnDate(date),
        dateFieldLabel,
        icon,
        priority: 0,
        shouldNotify: false,
        color: 'secondary',
    };

    const notice = (
        title,
        label,
        priority,
        color,
        customIcon = icon
    ) => ({
        ...base,
        title,
        label,
        priority,
        color,
        icon: customIcon,
        shouldNotify: true,
    });

    if (daysRemaining === null) {
        return {
            ...base,
            label: 'Tanggal belum tersedia.',
        };
    }

    /*
     * H-0
     * Prioritas 500
     */

    if (daysRemaining === 0) {

        return notice(
            `${name} Hari Ini`,
            'Hari ini (H-0)',
            500,
            'warning'
        );

    }

    /*
     * H-1
     * Prioritas 400
     */

    if (daysRemaining === 1) {

        return notice(
            `${name} Besok`,
            'Besok (H-1)',
            400,
            'warning'
        );

    }

    /*
     * JADWAL SUDAH TERLEWATI
     */

    if (daysRemaining < 0) {

        const overdueDays = Math.abs(
            daysRemaining
        );

        /*
         * Pengembalian terlambat:
         * Prioritas tertinggi, 600.
         */

        if (mode === 'return') {

            return notice(
                'Pengembalian Barang Terlambat',
                `Terlambat ${overdueDays} hari`,
                600,
                'danger',
                'bi-exclamation-triangle-fill'
            );

        }

        /*
         * Pengambilan melewati jadwal:
         * Prioritas 300.
         */

        if (mode === 'pickup') {

            return notice(
                `${name} Belum Diselesaikan`,
                `Jadwal telah lewat ${overdueDays} hari`,
                300,
                'danger',
                'bi-exclamation-circle-fill'
            );

        }

        /*
         * Tindak lanjut HUMAS:
         * Prioritas 200.
         */

        if (mode === 'followup') {

            return notice(
                'Tindak Lanjut Hasil HUMAS',
                `Jadwal kegiatan telah lewat ${overdueDays} hari. Layanan belum ditandai selesai.`,
                200,
                'info',
                'bi-clipboard-check'
            );

        }

        /*
         * Agenda Direktorat yang telah berlalu
         * tidak memerlukan reminder lagi.
         */

        return {
            ...base,
            label: 'Jadwal telah berlalu',
        };

    }

    /*
     * Lebih dari H-1
     */

    return {
        ...base,
        label: `${daysRemaining} hari lagi`,
        color: 'success',
    };

}

/*
|--------------------------------------------------------------------------
| MERCHANDISE
|--------------------------------------------------------------------------
*/

export function getMerchandiseReminder(
    item,
    now = new Date()
) {

    return item?.status === 'approved'

        ? getReminderInfo(
            'merchandise_pickup',
            item.pickup_date,
            now
        )

        : null;

}

/*
|--------------------------------------------------------------------------
| PENGAMBILAN PEMINJAMAN DAN Request Kop, Amplop & Map
|--------------------------------------------------------------------------
*/

export function getBorrowPickupInfo(
    item,
    now = new Date()
) {

    if (item?.status !== 'approved') {
        return null;
    }

    const type =
        item.request_type || 'borrow';

    if (
        !['borrow', 'asset_request'].includes(type)
    ) {
        return null;
    }

    return getReminderInfo(

        type === 'asset_request'
            ? 'asset_pickup'
            : 'borrowing_pickup',

        item.borrow_date,

        now

    );

}

/*
|--------------------------------------------------------------------------
| PENGEMBALIAN PEMINJAMAN
|--------------------------------------------------------------------------
*/

export function getBorrowReturnInfo(
    item,
    now = new Date()
) {

    if (
        item?.status !== 'borrowed' ||
        (item.request_type || 'borrow') !== 'borrow'
    ) {
        return null;
    }

    const info = getReminderInfo(
        'borrowing_return',
        item.return_date,
        now
    );

    if (info.daysRemaining === 0) {

        return {
            ...info,
            label: 'Batas pengembalian hari ini',
        };

    }

    if (info.daysRemaining === 1) {

        return {
            ...info,
            title: 'Pengingat Pengembalian H-1',
            label: 'Pengembalian barang besok (H-1)',
        };

    }

    if (info.daysRemaining > 1) {

        return {
            ...info,
            label:
                `${info.daysRemaining} hari menuju pengembalian`,
        };

    }

    return info;

}

export function getBorrowActionInfo(
    item,
    now = new Date()
) {

    return (
        getBorrowReturnInfo(item, now) ||
        getBorrowPickupInfo(item, now)
    );

}

/*
|--------------------------------------------------------------------------
| KEGIATAN HUMAS
|--------------------------------------------------------------------------
*/

export function getHumasReminder(
    item,
    now = new Date()
) {

    return ['approved', 'processing'].includes(
        item?.status
    )

        ? getReminderInfo(
            'humas_event',
            item.event_date,
            now
        )

        : null;

}

/*
|--------------------------------------------------------------------------
| JADWAL DIREKTORAT
|--------------------------------------------------------------------------
*/

export function getDirectorateReminder(
    item,
    now = new Date()
) {

    return item?.status === 'approved'

        ? getReminderInfo(
            'directorate_event',
            item.event_date,
            now
        )

        : null;

}

/*
|--------------------------------------------------------------------------
| MEMBENTUK NOTIFIKASI
|--------------------------------------------------------------------------
*/

function buildReminderList(
    items,
    kind,
    reminder,
    basePath,
    isAdmin,
    now
) {

    if (!Array.isArray(items)) {
        return [];
    }

    return items.flatMap((item) => {

        const info = reminder(item, now);

        if (
            !item?.id ||
            !info?.shouldNotify
        ) {
            return [];
        }

        const code =
            item.order_code ||
            item.service_code ||
            item.borrow_code ||
            item.request_code ||
            (
                kind === 'directorate_schedule'
                    ? `JAD-${item.id}`
                    : `#${item.id}`
            );

        const name =
            item.event_name ||
            item.coverage_type ||
            item.purpose ||
            item.title ||
            '';

        const requester =
            item.applicant_name ||
            item.user?.name ||
            item.requester_name ||
            item.requester?.name ||
            '';

        const adminPaths = {

            merchandise:
                `/admin/orders/${item.id}`,

            humas:
                `/admin/humas-services/${item.id}`,

            borrowing:
                `/admin/borrow-requests/${item.id}`,

            directorate_schedule:
                '/admin/director-schedule/requests',

        };

        const path = isAdmin

            ? adminPaths[kind]

            : `${basePath}/my-requests/${kind}/${item.id}/detail`;

        return [

            {
                id:
                    `service-reminder-${info.reminderType}-${item.id}`,

                title: info.title,

                description: [
                    code,
                    name,
                    isAdmin ? requester : '',
                ].filter(Boolean).join(' • '),

                meta:
                    `${info.label} • ${info.dueDateLabel}`,

                color: info.color,

                icon: info.icon,

                path,

                /*
                 * Gunakan waktu pengajuan aktual
                 * untuk membedakan reminder yang
                 * mempunyai prioritas sama.
                 */

                sortDate:
                    item.approved_at ||
                    item.reviewed_at ||
                    item.submitted_at ||
                    item.created_at ||
                    `${getTodayWib(now)}T00:00:00+07:00`,

                persistent: true,

                reminderPriority:
                    info.priority,

                returnReminderPriority:
                    info.priority,

            },

        ];

    });

}

/*
|--------------------------------------------------------------------------
| KOMPATIBILITAS REMINDER SEBELUMNYA
|--------------------------------------------------------------------------
*/

export function buildBorrowReturnNotifications(
    items,
    basePath = '/user',
    isAdmin = false,
    now = new Date()
) {

    return buildReminderList(
        items,
        'borrowing',
        getBorrowReturnInfo,
        basePath,
        isAdmin,
        now
    );

}

/*
|--------------------------------------------------------------------------
| REMINDER TERINTEGRASI SELURUH LAYANAN
|--------------------------------------------------------------------------
*/

export function buildServiceReminders(
    data = {},
    basePath = '/user',
    now = new Date()
) {

    const configs = [

        [
            'merchandise',
            'myOrders',
            'orders',
            getMerchandiseReminder,
        ],

        [
            'humas',
            'myHumas',
            'humas',
            getHumasReminder,
        ],

        [
            'borrowing',
            'myBorrowing',
            'borrowing',
            getBorrowActionInfo,
        ],

        [
            'directorate_schedule',
            'mySchedules',
            'schedules',
            getDirectorateReminder,
        ],

    ];

    const unique = new Map();

    for (
        const [
            kind,
            userKey,
            adminKey,
            reminder,
        ] of configs
    ) {

        const items = [

            /*
             * Data pemohon terlebih dahulu.
             */

            ...buildReminderList(
                data[userKey],
                kind,
                reminder,
                basePath,
                false,
                now
            ),

            /*
             * Data admin diproses terakhir.
             * Jika terdapat pengajuan yang sama,
             * utamakan tautan halaman approval.
             */

            ...buildReminderList(
                data[adminKey],
                kind,
                reminder,
                basePath,
                true,
                now
            ),

        ];

        for (const item of items) {

            unique.set(
                item.id,
                item
            );

        }

    }

    /*
     * Urutkan berdasarkan urgensi.
     * Jika prioritas sama, tampilkan
     * pengajuan terbaru terlebih dahulu.
     */

    return [...unique.values()].sort(
        (a, b) =>

            b.reminderPriority -
            a.reminderPriority ||

            Date.parse(b.sortDate) -
            Date.parse(a.sortDate)

    );

}
