import {
    useEffect,
    useState,
    useCallback,
    useMemo,
} from 'react';

import api from '../../api/axios';

import {
    showConfirmAlert,
    showSuccessAlert,
    showErrorAlert,
} from '../../utils/sweetAlert';

const ROLE_LABELS = {
    superadmin: 'Superadmin',
    admin: 'Admin',
    admin_humas: 'Admin HUMAS',
    admin_sekpim: 'Admin SEKPiM',
    user: 'User',
};

const DEVICE_SESSIONS_ENDPOINT =
    '/monitoring/device-sessions';

const REFRESH_INTERVAL = 30000;

function getCurrentUser() {
    try {
        return JSON.parse(
            localStorage.getItem('admin_user') || '{}'
        );
    } catch {
        return {};
    }
}

function getDeviceInfo(userAgent) {
    const ua = String(userAgent || '');

    let browser = 'Browser tidak diketahui';
    let os = 'OS tidak diketahui';
    let device = 'Perangkat tidak diketahui';
    let icon = 'bi-device-hdd';

    // Browser
    if (/Edg\/|EdgA\/|EdgiOS\//i.test(ua)) {
        browser = 'Microsoft Edge';
    } else if (/OPR\/|Opera/i.test(ua)) {
        browser = 'Opera';
    } else if (/SamsungBrowser/i.test(ua)) {
        browser = 'Samsung Internet';
    } else if (/Firefox|FxiOS/i.test(ua)) {
        browser = 'Mozilla Firefox';
    } else if (/Chrome|CriOS/i.test(ua)) {
        browser = 'Google Chrome';
    } else if (/Safari/i.test(ua)) {
        browser = 'Safari';
    }

    // Operating system
    if (/Windows/i.test(ua)) {
        os = 'Windows';
    } else if (/Android/i.test(ua)) {
        os = 'Android';
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
        os = 'iOS / iPadOS';
    } else if (/Macintosh|Mac OS X/i.test(ua)) {
        os = 'macOS';
    } else if (/CrOS/i.test(ua)) {
        os = 'ChromeOS';
    } else if (/Linux/i.test(ua)) {
        os = 'Linux';
    }

    // Device type
    if (
        /iPad|Tablet/i.test(ua) ||
        (/Android/i.test(ua) &&
            !/Mobile/i.test(ua))
    ) {
        device = 'Tablet';
        icon = 'bi-tablet';
    } else if (
        /Mobile|iPhone|iPod|Android/i.test(ua)
    ) {
        device = 'Smartphone';
        icon = 'bi-phone';
    } else if (
        /Windows|Macintosh|Linux|CrOS/i.test(ua)
    ) {
        device = 'Desktop / Laptop';
        icon = 'bi-laptop';
    }

    return {
        browser,
        os,
        device,
        icon,
    };
}

function formatDate(value) {
    if (!value) {
        return '-';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '-';
    }

    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
    }).format(date);
}

function getErrorMessage(error, fallback) {
    const response = error.response?.data;

    if (response?.errors) {
        const firstError = Object.values(
            response.errors
        )[0];

        if (Array.isArray(firstError)) {
            return firstError[0] || fallback;
        }

        return String(firstError || fallback);
    }

    return response?.message || fallback;
}

function getSessionUserId(session) {
    return session.user?.id ?? session.user_id;
}

function isCurrentSession(session) {
    return (
        session.is_current === true ||
        session.is_current === 1 ||
        session.is_current === '1' ||
        session.is_current_session === true ||
        session.is_current_session === 1 ||
        session.is_current_device === true ||
        session.is_current_device === 1
    );
}

function isAllowed(value) {
    return value === true ||
        value === 1 ||
        value === '1';
}

export default function DeviceSessionsPage() {
    const currentUser = useMemo(
        () => getCurrentUser(),
        []
    );

    const isSuperadmin =
        currentUser.role === 'superadmin';


    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [revokingId, setRevokingId] =
        useState(null);

    const [lastRefresh, setLastRefresh] =
        useState(null);

    const [errorMessage, setErrorMessage] =
        useState('');

    const [canViewAll, setCanViewAll] =
        useState(isSuperadmin);

    const [canRevokeAll, setCanRevokeAll] =
        useState(isSuperadmin);

    const fetchSessions = useCallback(
        async (silent = false, signal = undefined) => {
            try {
                if (!silent) {
                    setLoading(true);
                }

                setRefreshing(true);

                const response = await api.get(
                    DEVICE_SESSIONS_ENDPOINT,
                    {
                        signal,
                        params: {
                            scope: window.location.pathname.startsWith('/admin')
                                ? 'all'
                                : 'own',
                        },
                    }
                );

                const responseData =
                    response.data?.data;

                const meta =
                    response.data?.meta ||
                    responseData?.meta ||
                    {};

                let sessionList;

                if (Array.isArray(responseData)) {
                    sessionList = responseData;
                } else if (
                    Array.isArray(responseData?.sessions)
                ) {
                    sessionList = responseData.sessions;
                } else if (
                    Array.isArray(responseData?.data)
                ) {
                    sessionList = responseData.data;
                } else if (
                    Array.isArray(response.data?.sessions)
                ) {
                    sessionList = response.data.sessions;
                } else {
                    throw new Error(
                        'Format data perangkat tidak sesuai.'
                    );
                }

                const allowedViewAll =
                    isSuperadmin ||
                    isAllowed(meta.can_view_all);

                const allowedRevokeAll =
                    isSuperadmin ||
                    isAllowed(meta.can_revoke_all);

                setCanViewAll(allowedViewAll);
                setCanRevokeAll(allowedRevokeAll);

                // Pembatasan tambahan di frontend.
                // Otorisasi utama tetap dilakukan backend.
                if (!allowedViewAll) {
                    sessionList = sessionList.filter(
                        (session) =>
                            currentUser.id != null &&
                            String(
                                getSessionUserId(session)
                            ) === String(currentUser.id)
                    );
                }

                setSessions(sessionList);
                setLastRefresh(new Date());
                setErrorMessage('');
            } catch (error) {
                if (
                    signal?.aborted ||
                    error.code === 'ERR_CANCELED'
                ) {
                    return;
                }

                console.error(
                    'Fetch device sessions error:',
                    error.response?.data || error
                );

                const message = getErrorMessage(
                    error,
                    error.response
                        ? 'Data perangkat gagal dimuat.'
                        : error.message ||
                          'Gagal terhubung ke server.'
                );

                setErrorMessage(message);

                if (
                    error.response?.status === 401 ||
                    error.response?.status === 403
                ) {
                    setSessions([]);
                    setCanViewAll(false);
                    setCanRevokeAll(false);
                }
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                    setRefreshing(false);
                }
            }
        },
        [
            currentUser.id,
            isSuperadmin,
        ]
    );

    useEffect(() => {
        const controller = new AbortController();

        fetchSessions(false, controller.signal);

        const interval = window.setInterval(() => {
            if (
                document.visibilityState === 'visible' &&
                revokingId === null
            ) {
                fetchSessions(true, controller.signal);
            }
        }, REFRESH_INTERVAL);

        return () => {
            controller.abort();
            window.clearInterval(interval);
        };
    }, [fetchSessions, revokingId]);

    const canRevokeSession = useCallback(
        (session) => {
            // Perangkat saat ini menggunakan logout biasa.
            if (isCurrentSession(session)) {
                return false;
            }

            if (
                session.can_revoke === false ||
                session.can_revoke === 0 ||
                session.can_revoke === '0'
            ) {
                return false;
            }

            const isOwnSession =
                currentUser.id != null &&
                String(getSessionUserId(session)) ===
                    String(currentUser.id);

            // Semua user dapat mengelola sesi miliknya.
            if (isOwnSession) {
                return true;
            }


            if (isSuperadmin) {
                return true;
            }

            return (
                canRevokeAll ||
                isAllowed(session.can_revoke)
            );
        },
        [
            currentUser.id,
            isSuperadmin,
            canRevokeAll,
        ]
    );

    const sortedSessions = useMemo(() => {
        return [...sessions].sort(
            (a, b) =>
                Number(isCurrentSession(b)) -
                Number(isCurrentSession(a))
        );
    }, [sessions]);

    const handleRevokeSession = async (session) => {
        if (
            revokingId !== null ||
            !canRevokeSession(session)
        ) {
            return;
        }

        const sessionId = session.id;

        if (sessionId == null) {
            showErrorAlert(
                'Logout Gagal',
                'ID sesi perangkat tidak ditemukan.'
            );

            return;
        }

        const user = session.user || {};

        const info = getDeviceInfo(
            session.user_agent
        );

        const deviceName =
            session.device_name ||
            `${info.browser} - ${info.os}`;

        const accountName =
            user.name ||
            session.user_name ||
            user.username ||
            session.username ||
            'Pengguna';

        const confirmation =
            await showConfirmAlert({
                title: 'Keluarkan Perangkat?',
                text:
                    `Perangkat ${deviceName} ` +
                    `milik ${accountName} akan ` +
                    'dikeluarkan dari sistem dan ' +
                    'harus login kembali.',
                icon: 'warning',
                confirmButtonText: 'Ya, keluarkan',
                cancelButtonText: 'Batal',
                confirmButtonColor: '#dc3545',
            });

        if (!confirmation?.isConfirmed) {
            return;
        }

        try {
            setRevokingId(sessionId);

            await api.delete(
                `${DEVICE_SESSIONS_ENDPOINT}/${sessionId}`
            );

            setSessions((previousSessions) =>
                previousSessions.filter(
                    (item) =>
                        String(item.id) !==
                        String(sessionId)
                )
            );

            await showSuccessAlert(
                'Perangkat Dikeluarkan',
                'Sesi perangkat berhasil dihentikan.'
            );

            await fetchSessions(true);
        } catch (error) {
            console.error(
                'Revoke device session error:',
                error.response?.data || error
            );

            showErrorAlert(
                'Logout Gagal',
                getErrorMessage(
                    error,
                    'Perangkat gagal dikeluarkan.'
                )
            );
        } finally {
            setRevokingId(null);
        }
    };

    return (
        <div className="container-fluid px-0">

            {/* PAGE HEADER */}

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">

                <div>

                    <h2 className="h5 fw-semibold mb-1">
                        Perangkat Online
                    </h2>

                    <p className="small text-muted mb-0">
                        {canViewAll
                            ? 'Daftar perangkat yang sedang terhubung dengan sistem.'
                            : 'Daftar perangkat yang sedang terhubung dengan akun Anda.'}
                    </p>

                </div>

                <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={
                        refreshing ||
                        revokingId !== null
                    }
                    onClick={() => fetchSessions(true)}
                >

                    {refreshing ? (
                        <span
                            className="spinner-border spinner-border-sm me-2"
                            aria-hidden="true"
                        />
                    ) : (
                        <i className="bi bi-arrow-clockwise me-2" />
                    )}

                    Perbarui

                </button>

            </div>

            {/* ERROR MESSAGE */}

            {errorMessage && (
                <div
                    className="alert alert-danger small"
                    role="alert"
                >
                    {errorMessage}

                    {sessions.length > 0 && (
                        <div className="mt-1">
                            Data perangkat mungkin sudah tidak aktual.
                        </div>
                    )}
                </div>
            )}

            {/* DEVICE TABLE */}

            <div className="card border ui-radius-card">

                <div className="card-body p-3">

                    <div className="table-responsive">

                        <table className="table table-hover align-middle mb-0">

                            <thead className="table-light">

                                <tr>
                                    <th>No.</th>
                                    <th>Nama Pengguna</th>
                                    <th>Role</th>
                                    <th>Perangkat</th>
                                    <th>Browser</th>
                                    <th>IP Address</th>
                                    <th>Status</th>

                                    <th className="text-center">
                                        Aksi
                                    </th>
                                </tr>

                            </thead>

                            <tbody>

                                {loading ? (

                                    <tr>

                                        <td
                                            colSpan={8}
                                            className="text-center py-5"
                                        >

                                            <span
                                                className="spinner-border spinner-border-sm me-2"
                                                aria-hidden="true"
                                            />

                                            Memuat data...

                                        </td>

                                    </tr>

                                ) : sortedSessions.length === 0 ? (

                                    <tr>

                                        <td
                                            colSpan={8}
                                            className="text-center text-muted py-5"
                                        >

                                            {errorMessage
                                                ? 'Data perangkat gagal dimuat.'
                                                : 'Tidak ada perangkat online yang terdeteksi.'}

                                        </td>

                                    </tr>

                                ) : (

                                    sortedSessions.map(
                                        (session, index) => {

                                            const user =
                                                session.user || {};

                                            const info =
                                                getDeviceInfo(
                                                    session.user_agent
                                                );

                                            const current =
                                                isCurrentSession(
                                                    session
                                                );

                                            const role =
                                                user.role ||
                                                session.role ||
                                                '-';

                                            const name =
                                                user.name ||
                                                session.user_name ||
                                                session.name ||
                                                '-';

                                            const username =
                                                user.username ||
                                                session.username ||
                                                '-';

                                            const device =
                                                session.platform ||
                                                (
                                                    info.os ===
                                                    'OS tidak diketahui'
                                                        ? 'Tidak diketahui'
                                                        : info.os
                                                );

                                            const browserLabels = {
                                                'Google Chrome': 'Chrome',
                                                'Mozilla Firefox': 'Firefox',
                                                'Microsoft Edge': 'Edge',
                                                'Browser tidak diketahui': 'Tidak diketahui',
                                            };

                                            const browser =
                                                session.browser ||
                                                browserLabels[info.browser] ||
                                                info.browser;

                                            const isRevoking =
                                                String(revokingId) ===
                                                String(session.id);

                                            return (

                                                <tr key={session.id}>

                                                    {/* NUMBER */}

                                                    <td>
                                                        {index + 1}
                                                    </td>

                                                    {/* USER */}

                                                    <td>

                                                        <div className="fw-semibold">
                                                            {name}
                                                        </div>

                                                        <div className="small text-muted">
                                                            {username}
                                                        </div>

                                                        {current && (

                                                            <div className="small text-primary">
                                                                Perangkat ini
                                                            </div>

                                                        )}

                                                    </td>

                                                    {/* ROLE */}

                                                    <td>

                                                        {ROLE_LABELS[role] || role}

                                                    </td>

                                                    {/* DEVICE */}

                                                    <td>
                                                        {device}
                                                    </td>

                                                    {/* BROWSER */}

                                                    <td>
                                                        {browser}
                                                    </td>

                                                    {/* IP ADDRESS */}

                                                    <td className="small text-nowrap">

                                                        {session.ip_address || '-'}

                                                    </td>

                                                    {/* ONLINE STATUS */}

                                                    <td className="text-nowrap">

                                                        <span
                                                            className={
                                                                errorMessage
                                                                    ? 'text-muted fw-semibold small'
                                                                    : 'text-success fw-semibold small'
                                                            }
                                                        >

                                                            <i
                                                                className="bi bi-circle-fill me-2"
                                                                style={{
                                                                    fontSize: 7,
                                                                }}
                                                            />

                                                            {errorMessage
                                                                ? 'Terakhir Online'
                                                                : 'Online'}

                                                        </span>

                                                    </td>

                                                    {/* ACTION */}

                                                    <td className="text-center text-nowrap">

                                                        {current ? (

                                                            <span className="text-muted small">
                                                                -
                                                            </span>

                                                        ) : canRevokeSession(session) ? (

                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-danger"
                                                                disabled={
                                                                    revokingId !== null ||
                                                                    refreshing ||
                                                                    Boolean(errorMessage)
                                                                }
                                                                onClick={() =>
                                                                    handleRevokeSession(
                                                                        session
                                                                    )
                                                                }
                                                                title="Keluarkan perangkat"
                                                            >

                                                                {isRevoking ? (

                                                                    <>

                                                                        <span
                                                                            className="spinner-border spinner-border-sm me-1"
                                                                            aria-hidden="true"
                                                                        />

                                                                        Logout...

                                                                    </>

                                                                ) : (

                                                                    <>

                                                                        <i className="bi bi-box-arrow-right me-1" />

                                                                        Logout

                                                                    </>

                                                                )}

                                                            </button>

                                                        ) : (

                                                            <span
                                                                className="text-muted small"
                                                                title="Tidak memiliki izin logout perangkat ini"
                                                            >
                                                                -
                                                            </span>

                                                        )}

                                                    </td>

                                                </tr>

                                            );

                                        }
                                    )

                                )}

                            </tbody>

                        </table>

                    </div>

                </div>

            </div>

            {/* LAST UPDATED */}

            <div className="small text-muted mt-3">

                Diperbarui otomatis setiap 30 detik.

                {lastRefresh && (

                    <>

                        {' '}Terakhir diperbarui:{' '}

                        {formatDate(lastRefresh)} WIB.

                    </>

                )}

            </div>

        </div>
    );
}
