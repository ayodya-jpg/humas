/*
|--------------------------------------------------------------------------
| HUMAS - Silent Idle Session
|--------------------------------------------------------------------------
|
| Logout otomatis setelah 15 menit tanpa aktivitas.
|
| Tidak menampilkan countdown, timer,
| progress bar, popup, atau indikator waktu.
|
*/

export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

const STORAGE_PREFIX = 'humas:idle:';

const ACTIVITY_EVENTS = [
    'pointerdown',
    'pointermove',
    'keydown',
    'wheel',
    'touchstart',
    'scroll',
];

export function remainingIdleMs(
    lastActivity,
    now = Date.now()
) {
    return Math.max(
        0,
        Math.min(
            IDLE_TIMEOUT_MS,
            IDLE_TIMEOUT_MS - (now - lastActivity)
        )
    );
}

export function buildIdlePayload(
    lastActivity,
    lastReported,
    now = Date.now()
) {
    if (lastActivity <= lastReported) {
        return {};
    }

    const age = Math.max(
        0,
        now - lastActivity
    );

    if (age >= IDLE_TIMEOUT_MS) {
        return {};
    }

    return {
        activity_age_ms: Math.floor(age),
    };
}

export function startIdleSession({
    apiBaseUrl,
    onActivity,
}) {

    const token = localStorage.getItem(
        'admin_token'
    );

    if (!token) {

        return {
            prepare: () => null,
            acknowledge: () => {},
            stop: () => {},
        };
    }

    /*
     * Token Sanctum menggunakan format ID|secret.
     *
     * Hanya ID yang dipakai sebagai key penyimpanan.
     * Secret token tidak disimpan kembali.
     */

    const tokenId =
        /^\d+\|/.test(token)
            ? token.split('|')[0]
            : 'current';

    const storageKey =
        `${STORAGE_PREFIX}${tokenId}`;

    const readStoredActivity = () => {

        const value = Number(
            localStorage.getItem(storageKey)
        );

        return (
            Number.isFinite(value) &&
            value > 0 &&
            value <= Date.now()
        )
            ? value
            : 0;
    };

    let lastActivity =
        readStoredActivity() || Date.now();

    let lastReported = 0;

    let stopped = false;

    let expiring = false;

    /*
     * Pertahankan aktivitas lintas tab browser.
     * Refresh halaman tidak mereset idle timeout.
     */

    localStorage.setItem(
        storageKey,
        String(lastActivity)
    );

    const sameSession = () =>
        localStorage.getItem('admin_token') === token;

    const getLastActivity = () => {

        lastActivity = Math.max(
            lastActivity,
            readStoredActivity()
        );

        return lastActivity;
    };

    const loginUrl = () => {

        const previousPath = encodeURIComponent(
            window.location.pathname +
            window.location.search
        );

        return `/login?expired=1&from=${previousPath}`;
    };

    const expireSession = () => {

        if (
            stopped ||
            expiring ||
            !sameSession()
        ) {
            return;
        }

        expiring = true;

        /*
         * Cabut token perangkat saat ini.
         *
         * Jika request gagal karena jaringan,
         * expiration backend tetap berlaku.
         */

        void fetch(
            `${apiBaseUrl}/admin/logout`,
            {
                method: 'POST',

                headers: {
                    Accept: 'application/json',
                    Authorization: `Bearer ${token}`,
                },

                credentials: 'omit',

                keepalive: true,
            }
        ).catch(() => {});

        /*
         * Hapus sesi lokal dan arahkan ke login.
         *
         * Tidak ada popup atau tampilan pewaktu.
         */

        localStorage.removeItem(storageKey);

        localStorage.removeItem('admin_token');

        localStorage.removeItem('admin_user');

        window.location.replace(loginUrl());
    };

    const check = () => {

        if (
            stopped ||
            expiring ||
            !sameSession()
        ) {
            return false;
        }

        if (
            remainingIdleMs(
                getLastActivity()
            ) === 0
        ) {

            expireSession();

            return false;
        }

        return true;
    };

    const registerActivity = (event) => {

        if (
            stopped ||
            expiring ||
            !event.isTrusted ||
            document.visibilityState !== 'visible'
        ) {
            return;
        }

        /*
         * Jangan mengaktifkan kembali sesi
         * yang sudah melewati batas 15 menit.
         */

        if (!check()) {
            return;
        }

        const now = Date.now();

        const previousActivity = getLastActivity();

        lastActivity = now;

        /*
         * Batasi penulisan localStorage agar
         * mouse movement tidak menyebabkan
         * penulisan berlebihan.
         */

        if (
            now - readStoredActivity() >= 1000
        ) {

            localStorage.setItem(
                storageKey,
                String(now)
            );
        }

        /*
         * Jika pengguna kembali beraktivitas
         * setelah jeda, lakukan heartbeat segera.
         *
         * Tidak menunggu jadwal polling berikutnya.
         */

        if (
            now - previousActivity >= 30000 &&
            typeof onActivity === 'function'
        ) {

            onActivity();
        }
    };

    const onStorage = (event) => {

        if (event.key === 'admin_token') {

            if (!localStorage.getItem('admin_token')) {

                window.location.replace(
                    loginUrl()
                );

                return;
            }

            if (!sameSession()) {

                window.location.reload();

                return;
            }
        }

        if (event.key === storageKey) {

            getLastActivity();

            check();
        }
    };

    /*
     * Timer ini hanya bekerja secara internal.
     * Tidak dirender ke halaman.
     */

    const timer = window.setInterval(
        check,
        1000
    );

    ACTIVITY_EVENTS.forEach(eventName => {

        window.addEventListener(
            eventName,
            registerActivity,
            {
                passive: true,
                capture: true,
            }
        );
    });

    window.addEventListener(
        'focus',
        check
    );

    document.addEventListener(
        'visibilitychange',
        check
    );

    window.addEventListener(
        'storage',
        onStorage
    );

    check();

    return {

        /*
         * Mengambil payload untuk heartbeat.
         *
         * Tidak ada aktivitas baru:
         * heartbeat mengirim object kosong.
         */

        prepare() {

            if (!check()) {
                return null;
            }

            const activity = getLastActivity();

            return {
                activity,

                payload: buildIdlePayload(
                    activity,
                    lastReported
                ),
            };
        },

        /*
         * Tandai aktivitas yang berhasil
         * dikirim ke backend.
         */

        acknowledge(result) {

            if (
                !result ||
                !sameSession() ||
                !Object.hasOwn(
                    result.payload,
                    'activity_age_ms'
                )
            ) {
                return;
            }

            lastReported = Math.max(
                lastReported,
                result.activity
            );
        },

        stop() {

            stopped = true;

            window.clearInterval(timer);

            ACTIVITY_EVENTS.forEach(eventName => {

                window.removeEventListener(
                    eventName,
                    registerActivity,
                    true
                );
            });

            window.removeEventListener(
                'focus',
                check
            );

            document.removeEventListener(
                'visibilitychange',
                check
            );

            window.removeEventListener(
                'storage',
                onStorage
            );
        },
    };
}