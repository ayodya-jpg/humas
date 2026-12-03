const DAY_MS = 24 * 60 * 60 * 1000;

const WIB_FORMATTER = new Intl.DateTimeFormat(
    'en-GB',
    {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }
);

/*
|--------------------------------------------------------------------------
| TANGGAL DAN FORMAT WIB
|--------------------------------------------------------------------------
*/

export function getTodayWib(now = new Date()) {
    const parts = WIB_FORMATTER.formatToParts(now);

    const values = Object.fromEntries(
        parts.map(({ type, value }) => [type, value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

function parseCalendarDate(value) {
    const date = String(value || '').slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return null;
    }

    const timestamp = Date.parse(
        `${date}T00:00:00Z`
    );

    if (!Number.isFinite(timestamp)) {
        return null;
    }

    if (
        new Date(timestamp)
            .toISOString()
            .slice(0, 10) !== date
    ) {
        return null;
    }

    return timestamp;
}

export function formatReturnDate(value) {
    const timestamp = parseCalendarDate(value);

    if (timestamp === null) {
        return '-';
    }

    return new Date(timestamp).toLocaleDateString(
        'id-ID',
        {
            timeZone: 'UTC',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }
    );
}

export function getDaysRemaining(
    date,
    now = new Date()
) {
    const target = parseCalendarDate(date);

    const today = parseCalendarDate(
        getTodayWib(now)
    );

    if (target === null || today === null) {
        return null;
    }

    return Math.round(
        (target - today) / DAY_MS
    );
}

/*
|--------------------------------------------------------------------------
| KONFIGURASI REMINDER
|--------------------------------------------------------------------------
*/

const REMINDER_CONFIG = {

    merchandise_pickup: {
        label: 'Pengambilan Merchandise',
        dateFieldLabel: 'Tanggal Pengambilan',
        icon: 'bi-gift-fill',
        overdue: true,
    },

    borrowing_pickup: {
        label: 'Pengambilan Barang Peminjaman',
        dateFieldLabel: 'Tanggal Pengambilan',
        icon: 'bi-box-arrow-up-right',
        overdue: true,
    },

    borrowing_return: {
        label: 'Pengembalian Barang',
        dateFieldLabel: 'Batas Pengembalian',
        icon: 'bi-box-arrow-in-down-left',
        overdue: true,
    },

    asset_pickup: {
        label: 'Pengambilan Kop, Map & Amplop Tel-U',
        dateFieldLabel: 'Tanggal Pengambilan',
        icon: 'bi-folder-fill',
        overdue: true,
    },

    humas_event: {
        label: 'Kegiatan HUMAS',
        dateFieldLabel: 'Tanggal Kegiatan',
        icon: 'bi-camera-reels-fill',
        overdue: false,
        followUp: true,
    },

    directorate_event: {
        label: 'Agenda Direktorat',
        dateFieldLabel: 'Tanggal Agenda',
        icon: 'bi-calendar-event-fill',
        overdue: false,
    },

};

/*
|--------------------------------------------------------------------------
| PERHITUNGAN REMINDER UMUM
|--------------------------------------------------------------------------
*/

export function getReminderInfo(
    reminderType,
    date,
    now = new Date()
) {

    const config = REMINDER_CONFIG[reminderType];

    if (!config) {
        return null;
    }

    const daysRemaining = getDaysRemaining(
        date,
        now
    );

    const dueDateLabel = formatReturnDate(date);

    const base = {
        reminderType,
        daysRemaining,
        dueDateLabel,
        dateFieldLabel: config.dateFieldLabel,
        icon: config.icon,
    };

    if (daysRemaining === null) {

        return {
            ...base,
            label: 'Tanggal belum tersedia.',
            color: 'secondary',
            priority: 0,
            shouldNotify: false,
        };

    }

    /*
     * H-1
     */

    if (daysRemaining === 1) {

        return {
            ...base,
            title: `${config.label} Besok`,
            label: 'Besok (H-1)',
            color: 'warning',
            priority: 1,
            shouldNotify: true,
        };

    }

    /*
     * H-0
     */

    if (daysRemaining === 0) {

        return {
            ...base,
            title: `${config.label} Hari Ini`,
            label: 'Hari ini (H-0)',
            color: 'warning',
            priority: 2,
            shouldNotify: true,
        };

    }

    /*
     * MELEWATI TANGGAL
     */

    if (daysRemaining < 0) {

        const overdueDays = Math.abs(
            daysRemaining
        );

        /*
         * Pengembalian barang terlambat.
         */

        if (reminderType === 'borrowing_return') {

            return {
                ...base,
                title: 'Pengembalian Barang Terlambat',
                label: `Terlambat ${overdueDays} hari`,
                color: 'danger',
                icon: 'bi-exclamation-triangle-fill',
                priority: 4,
                shouldNotify: true,
            };

        }

        /*
         * Pengambilan belum diselesaikan.
         */

        if (config.overdue) {

            return {
                ...base,
                title: `${config.label} Belum Diselesaikan`,
                label:
                    `Jadwal telah lewat ${overdueDays} hari`,
                color: 'danger',
                icon: 'bi-exclamation-circle-fill',
                priority: 3,
                shouldNotify: true,
            };

        }

        /*
         * Tindak lanjut HUMAS.
         * Bukan penilaian keterlambatan SLA.
         */

        if (config.followUp) {

            return {
                ...base,
                title: 'Tindak Lanjut Hasil HUMAS',
                label:
                    `Jadwal kegiatan telah lewat ${overdueDays} hari. Layanan belum ditandai selesai.`,
                color: 'info',
                icon: 'bi-clipboard-check',
                priority: 1,
                shouldNotify: true,
            };

        }

        /*
         * Agenda Direktorat yang sudah berlalu
         * tidak dianggap terlambat.
         */

        return {
            ...base,
            label: 'Jadwal telah berlalu',
            color: 'secondary',
            priority: 0,
            shouldNotify: false,
        };

    }

    /*
     * MASIH LEBIH DARI H-1
     */

    return {
        ...base,
        label: `${daysRemaining} hari lagi`,
        color: 'success',
        priority: 0,
        shouldNotify: false,
    };

}

/*
|--------------------------------------------------------------------------
| REMINDER MERCHANDISE
|--------------------------------------------------------------------------
*/

export function getMerchandiseReminder(
    item,
    now = new Date()
) {

    if (
        !item ||
        item.status !== 'approved'
    ) {
        return null;
    }

    return getReminderInfo(
        'merchandise_pickup',
        item.pickup_date,
        now
    );

}

/*
|--------------------------------------------------------------------------
| REMINDER PENGAMBILAN PEMINJAMAN DAN REQUEST BARANG
|--------------------------------------------------------------------------
*/

export function getBorrowPickupInfo(
    item,
    now = new Date()
) {

    if (
        !item ||
        item.status !== 'approved'
    ) {
        return null;
    }

    const type = item.request_type || 'borrow';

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
| REMINDER PENGEMBALIAN PEMINJAMAN
|--------------------------------------------------------------------------
*/

export function getBorrowReturnInfo(
    item,
    now = new Date()
) {

    if (
        !item ||
        (item.request_type || 'borrow') !== 'borrow' ||
        item.status !== 'borrowed'
    ) {
        return null;
    }

    const info = getReminderInfo(
        'borrowing_return',
        item.return_date,
        now
    );

    /*
     * Pertahankan kompatibilitas label
     * pengembalian dari utility sebelumnya.
     */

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
| REMINDER HUMAS
|--------------------------------------------------------------------------
*/

export function getHumasReminder(
    item,
    now = new Date()
) {

    if (
        !item ||
        !['approved', 'processing'].includes(
            item.status
        )
    ) {
        return null;
    }

    return getReminderInfo(
        'humas_event',
        item.event_date,
        now
    );

}

/*
|--------------------------------------------------------------------------
| REMINDER JADWAL DIREKTORAT
|--------------------------------------------------------------------------
*/

export function getDirectorateReminder(
    item,
    now = new Date()
) {

    if (
        !item ||
        item.status !== 'approved'
    ) {
        return null;
    }

    return getReminderInfo(
        'directorate_event',
        item.event_date,
        now
    );

}

/*
|--------------------------------------------------------------------------
| PEMBENTUK NOTIFIKASI
|--------------------------------------------------------------------------
*/

function createNotification(
    item,
    info,
    kind,
    basePath,
    isAdmin,
    now
) {

    if (
        !item?.id ||
        !info?.shouldNotify
    ) {
        return null;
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

    const title =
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

    const description = [
        code,
        title,
        isAdmin ? requester : '',
    ].filter(Boolean).join(' • ');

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

    return {

        id:
            `service-reminder-${info.reminderType}-${item.id}`,

        title: info.title,

        description,

        meta:
            `${info.label} • ${info.dueDateLabel}`,

        color: info.color,

        icon: info.icon,

        path,

        sortDate:
            `${getTodayWib(now)}T00:00:00+07:00`,

        persistent: true,

        reminderPriority:
            info.priority,

        returnReminderPriority:
            info.priority,

    };

}

/*
|--------------------------------------------------------------------------
| GENERATOR REMINDER PER LAYANAN
|--------------------------------------------------------------------------
*/

function buildReminderList(
    items,
    kind,
    reminderFunction,
    basePath,
    isAdmin,
    now
) {

    if (!Array.isArray(items)) {
        return [];
    }

    return items.flatMap((item) => {

        const info = reminderFunction(item, now);

        const notification = createNotification(
            item,
            info,
            kind,
            basePath,
            isAdmin,
            now
        );

        return notification
            ? [notification]
            : [];

    });

}

/*
|--------------------------------------------------------------------------
| KOMPATIBILITAS REMINDER PENGEMBALIAN LAMA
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

        {
            kind: 'merchandise',
            userKey: 'myOrders',
            adminKey: 'orders',
            reminder: getMerchandiseReminder,
        },

        {
            kind: 'humas',
            userKey: 'myHumas',
            adminKey: 'humas',
            reminder: getHumasReminder,
        },

        {
            kind: 'borrowing',
            userKey: 'myBorrowing',
            adminKey: 'borrowing',
            reminder: getBorrowActionInfo,
        },

        {
            kind: 'directorate_schedule',
            userKey: 'mySchedules',
            adminKey: 'schedules',
            reminder: getDirectorateReminder,
        },

    ];

    const result = [];

    configs.forEach((config) => {

        /*
         * Reminder admin menggunakan data
         * yang diperbolehkan oleh API.
         */

        result.push(

            ...buildReminderList(
                data[config.adminKey],
                config.kind,
                config.reminder,
                basePath,
                true,
                now
            )

        );

        /*
         * Reminder pemohon menggunakan
         * riwayat pengajuan miliknya sendiri.
         */

        result.push(

            ...buildReminderList(
                data[config.userKey],
                config.kind,
                config.reminder,
                basePath,
                false,
                now
            )

        );

    });

    /*
     * Hindari notifikasi ganda apabila admin
     * sekaligus merupakan pemohon pengajuan.
     */

    return Array.from(

        new Map(
            result.map((item) => [
                item.id,
                item,
            ])
        ).values()

    );

}
