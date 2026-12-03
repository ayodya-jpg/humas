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

    const isRegularUser =
        currentUser.role === 'user';

    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [search, setSearch] = useState('');
    const [selectedRole, setSelectedRole] =
        useState('all');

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
                    { signal }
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
                    (
                        !isRegularUser &&
                        isAllowed(meta.can_view_all)
                    );

                const allowedRevokeAll =
                    isSuperadmin ||
                    (
                        !isRegularUser &&
                        isAllowed(meta.can_revoke_all)
                    );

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
            isRegularUser,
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

            if (isRegularUser) {
                return false;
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
            isRegularUser,
            isSuperadmin,
            canRevokeAll,
        ]
    );

    const filteredSessions = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        return sessions
            .filter((session) => {
                const user = session.user || {};

                const deviceInfo = getDeviceInfo(
                    session.user_agent
                );

                const role =
                    user.role ||
                    session.role ||
                    'user';

                const searchableValues = [
                    user.name,
                    user.username,
                    user.email,
                    session.user_name,
                    session.username,
                    session.ip_address,
                    session.device_name,
                    session.browser,
                    session.platform,
                    deviceInfo.browser,
                    deviceInfo.os,
                    deviceInfo.device,
                    ROLE_LABELS[role],
                ];

                const matchSearch =
                    searchableValues.some((value) =>
                        String(value || '')
                            .toLowerCase()
                            .includes(keyword)
                    );

                const matchRole =
                    selectedRole === 'all' ||
                    role === selectedRole;

                return matchSearch && matchRole;
            })
            .sort(
                (a, b) =>
                    Number(isCurrentSession(b)) -
                    Number(isCurrentSession(a))
            );
    }, [sessions, search, selectedRole]);

    const summary = useMemo(() => {
        const ownSessions = sessions.filter(
            (session) =>
                currentUser.id != null &&
                String(getSessionUserId(session)) ===
                    String(currentUser.id)
        );

        const uniqueUsers = new Set(
            sessions
                .map(getSessionUserId)
                .filter((id) => id != null)
                .map(String)
        );

        const mobileDevices = sessions.filter(
            (session) => {
                const info = getDeviceInfo(
                    session.user_agent
                );

                return (
                    info.device === 'Smartphone' ||
                    info.device === 'Tablet'
                );
            }
        );

        return {
            total: sessions.length,
            own: ownSessions.length,
            users: uniqueUsers.size,
            mobile: mobileDevices.length,
        };
    }, [sessions, currentUser.id]);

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
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
                <div>
                    <h4 className="fw-bold mb-1">
                        Perangkat Online
                    </h4>

                    <p className="text-muted mb-0">
                        {canViewAll
                            ? 'Pantau dan kelola perangkat pengguna yang terhubung ke sistem.'
                            : 'Pantau dan kelola perangkat yang terhubung dengan akun Anda.'}
                    </p>
                </div>

                <button
                    type="button"
                    className="btn btn-outline-secondary rounded-3"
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

                    Refresh
                </button>
            </div>

            {/* SUMMARY */}
            <div className="row g-3 mb-4">
                <div
                    className={
                        canViewAll
                            ? 'col-12 col-md-4'
                            : 'col-12 col-md-6'
                    }
                >
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                        <div className="card-body p-4">
                            <div className="d-flex align-items-center gap-3">
                                <div
                                    className="bg-success-subtle text-success rounded-3 d-flex align-items-center justify-content-center"
                                    style={{
                                        width: 52,
                                        height: 52,
                                        fontSize: 23,
                                    }}
                                >
                                    <i className="bi bi-wifi" />
                                </div>

                                <div>
                                    <div className="text-muted small">
                                        Perangkat Online
                                    </div>

                                    <h3 className="fw-bold mb-0">
                                        {summary.total}
                                    </h3>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {canViewAll && (
                    <div className="col-12 col-md-4">
                        <div className="card border-0 shadow-sm rounded-4 h-100">
                            <div className="card-body p-4">
                                <div className="d-flex align-items-center gap-3">
                                    <div
                                        className="bg-primary-subtle text-primary rounded-3 d-flex align-items-center justify-content-center"
                                        style={{
                                            width: 52,
                                            height: 52,
                                            fontSize: 23,
                                        }}
                                    >
                                        <i className="bi bi-people-fill" />
                                    </div>

                                    <div>
                                        <div className="text-muted small">
                                            Pengguna Online
                                        </div>

                                        <h3 className="fw-bold mb-0">
                                            {summary.users}
                                        </h3>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div
                    className={
                        canViewAll
                            ? 'col-12 col-md-4'
                            : 'col-12 col-md-6'
                    }
                >
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                        <div className="card-body p-4">
                            <div className="d-flex align-items-center gap-3">
                                <div
                                    className="bg-warning-subtle text-warning-emphasis rounded-3 d-flex align-items-center justify-content-center"
                                    style={{
                                        width: 52,
                                        height: 52,
                                        fontSize: 23,
                                    }}
                                >
                                    <i
                                        className={
                                            canViewAll
                                                ? 'bi bi-person-workspace'
                                                : 'bi bi-phone'
                                        }
                                    />
                                </div>

                                <div>
                                    <div className="text-muted small">
                                        {canViewAll
                                            ? 'Perangkat Saya'
                                            : 'Perangkat Mobile'}
                                    </div>

                                    <h3 className="fw-bold mb-0">
                                        {canViewAll
                                            ? summary.own
                                            : summary.mobile}
                                    </h3>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* SECURITY INFORMATION */}
            <div className="alert alert-light border rounded-3 d-flex align-items-start gap-3 mb-4">
                <i
                    className="bi bi-shield-check text-success fs-4"
                />

                <div>
                    <div className="fw-semibold mb-1">
                        Keamanan Perangkat
                    </div>

                    <div className="small text-muted">
                        Apabila terdapat perangkat yang
                        tidak dikenali, segera keluarkan
                        perangkat tersebut untuk menjaga
                        keamanan akun. Perangkat yang
                        dikeluarkan harus melakukan login
                        kembali untuk mengakses sistem.
                    </div>
                </div>
            </div>

            {/* ERROR */}
            {errorMessage && (
                <div
                    className="alert alert-danger rounded-3"
                    role="alert"
                >
                    <i className="bi bi-exclamation-circle me-2" />

                    {errorMessage}

                    {sessions.length > 0 && (
                        <div className="small mt-1">
                            Data yang ditampilkan merupakan
                            hasil pemuatan terakhir dan
                            mungkin sudah tidak aktual.
                        </div>
                    )}
                </div>
            )}

            {/* MAIN CARD */}
            <div className="card border-0 shadow-sm rounded-4">
                <div className="card-header bg-transparent border-0 p-4 pb-2">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
                        <div>
                            <h5 className="fw-bold mb-1">
                                Daftar Perangkat
                            </h5>

                            <div className="text-muted small">
                                {refreshing
                                    ? 'Memperbarui data perangkat...'
                                    : lastRefresh
                                      ? `Diperbarui ${formatDate(lastRefresh)} WIB`
                                      : 'Memuat perangkat...'}
                            </div>
                        </div>

                        <div className="d-flex flex-wrap gap-2">
                            {/* SEARCH */}
                            <div className="input-group">
                                <span className="input-group-text bg-white border-end-0">
                                    <i className="bi bi-search text-muted" />
                                </span>

                                <input
                                    type="search"
                                    className="form-control border-start-0"
                                    placeholder="Cari perangkat..."
                                    aria-label="Cari perangkat"
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(
                                            event.target.value
                                        )
                                    }
                                />
                            </div>

                            {/* ROLE FILTER */}
                            {canViewAll && (
                                <select
                                    className="form-select"
                                    aria-label="Filter role"
                                    value={selectedRole}
                                    onChange={(event) =>
                                        setSelectedRole(
                                            event.target.value
                                        )
                                    }
                                >
                                    <option value="all">
                                        Semua Role
                                    </option>

                                    {Object.entries(
                                        ROLE_LABELS
                                    ).map(
                                        ([value, label]) => (
                                            <option
                                                key={value}
                                                value={value}
                                            >
                                                {label}
                                            </option>
                                        )
                                    )}
                                </select>
                            )}
                        </div>
                    </div>
                </div>

                <div className="card-body p-4">
                    {loading ? (
                        <div className="text-center py-5">
                            <div
                                className="spinner-border text-danger mb-3"
                                role="status"
                            >
                                <span className="visually-hidden">
                                    Loading...
                                </span>
                            </div>

                            <div className="text-muted">
                                Memuat perangkat online...
                            </div>
                        </div>
                    ) : errorMessage &&
                      sessions.length === 0 ? (
                        <div className="text-center py-5">
                            <i
                                className="bi bi-exclamation-circle text-danger"
                                style={{ fontSize: 42 }}
                            />

                            <h6 className="fw-semibold mt-3">
                                Data Perangkat Gagal Dimuat
                            </h6>

                            <button
                                type="button"
                                className="btn btn-outline-danger btn-sm mt-2"
                                onClick={() =>
                                    fetchSessions(false)
                                }
                            >
                                Coba Lagi
                            </button>
                        </div>
                    ) : filteredSessions.length === 0 ? (
                        <div className="text-center py-5">
                            <i
                                className="bi bi-laptop text-muted"
                                style={{ fontSize: 48 }}
                            />

                            <h6 className="fw-semibold mt-3">
                                {search ||
                                selectedRole !== 'all'
                                    ? 'Perangkat Tidak Ditemukan'
                                    : 'Tidak Ada Perangkat Online'}
                            </h6>

                            <p className="text-muted small mb-0">
                                {search ||
                                selectedRole !== 'all'
                                    ? 'Coba gunakan kata kunci atau filter lainnya.'
                                    : 'Perangkat yang terhubung akan ditampilkan di sini.'}
                            </p>
                        </div>
                    ) : (
                        <div className="d-flex flex-column gap-3">
                            {filteredSessions.map(
                                (session) => {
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
                                        'user';

                                    const isRevoking =
                                        revokingId ===
                                        session.id;

                                    const deviceName =
                                        session.device_name ||
                                        `${
                                            session.browser ||
                                            info.browser
                                        } - ${
                                            session.platform ||
                                            info.os
                                        }`;

                                    return (
                                        <div
                                            key={session.id}
                                            className={
                                                `border rounded-4 p-3 p-md-4 ${
                                                    current
                                                        ? 'border-success bg-success-subtle'
                                                        : 'bg-white'
                                                }`
                                            }
                                        >
                                            <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
                                                <div
                                                    className="d-flex align-items-start gap-3 flex-grow-1"
                                                    style={{
                                                        minWidth: 0,
                                                    }}
                                                >
                                                    {/* DEVICE ICON */}
                                                    <div
                                                        className={
                                                            `rounded-3 d-flex align-items-center justify-content-center flex-shrink-0 ${
                                                                current
                                                                    ? 'bg-success text-white'
                                                                    : 'bg-light text-secondary'
                                                            }`
                                                        }
                                                        style={{
                                                            width: 56,
                                                            height: 56,
                                                            fontSize: 27,
                                                        }}
                                                    >
                                                        <i
                                                            className={
                                                                `bi ${info.icon}`
                                                            }
                                                        />
                                                    </div>

                                                    {/* DEVICE INFORMATION */}
                                                    <div
                                                        className="flex-grow-1"
                                                        style={{
                                                            minWidth: 0,
                                                        }}
                                                    >
                                                        <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                                            <h6 className="fw-bold mb-0 text-break">
                                                                {
                                                                    deviceName
                                                                }
                                                            </h6>

                                                            {current && (
                                                                <span className="badge rounded-pill bg-success">
                                                                    Perangkat Ini
                                                                </span>
                                                            )}

                                                            <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle">
                                                                <i className="bi bi-circle-fill me-1" />

                                                                {errorMessage
                                                                    ? 'Terakhir Online'
                                                                    : 'Online'}
                                                            </span>
                                                        </div>

                                                        <div className="text-muted small mb-2">
                                                            {
                                                                info.device
                                                            }
                                                        </div>

                                                        {canViewAll && (
                                                            <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                                                                <span className="fw-semibold small">
                                                                    <i className="bi bi-person me-1" />

                                                                    {user.name ||
                                                                        session.user_name ||
                                                                        user.username ||
                                                                        session.username ||
                                                                        '-'}
                                                                </span>

                                                                <span className="badge bg-secondary-subtle text-secondary-emphasis">
                                                                    {ROLE_LABELS[
                                                                        role
                                                                    ] ||
                                                                        role}
                                                                </span>

                                                                {(user.username ||
                                                                    session.username) && (
                                                                    <span className="text-muted small">
                                                                        @
                                                                        {user.username ||
                                                                            session.username}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}

                                                        <div className="row g-2">
                                                            <div className="col-12 col-md-6">
                                                                <div className="text-muted small">
                                                                    <i className="bi bi-globe2 me-2" />

                                                                    IP Address
                                                                </div>

                                                                <div className="small fw-semibold text-break">
                                                                    {session.ip_address ||
                                                                        '-'}
                                                                </div>
                                                            </div>

                                                            <div className="col-12 col-md-6">
                                                                <div className="text-muted small">
                                                                    <i className="bi bi-clock-history me-2" />

                                                                    Aktivitas Terakhir
                                                                </div>

                                                                <div className="small fw-semibold">
                                                                    {formatDate(
                                                                        session.last_seen_at ||
                                                                            session.last_activity_at ||
                                                                            session.last_active_at
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* SESSION ACTION */}
                                                <div className="flex-shrink-0">
                                                    {current ? (
                                                        <span className="text-success small fw-semibold">
                                                            <i className="bi bi-shield-check me-1" />

                                                            Sedang Digunakan
                                                        </span>
                                                    ) : canRevokeSession(
                                                          session
                                                      ) ? (
                                                        <button
                                                            type="button"
                                                            className="btn btn-outline-danger btn-sm rounded-3"
                                                            disabled={
                                                                revokingId !==
                                                                    null ||
                                                                refreshing
                                                            }
                                                            onClick={() =>
                                                                handleRevokeSession(
                                                                    session
                                                                )
                                                            }
                                                        >
                                                            {isRevoking ? (
                                                                <>
                                                                    <span className="spinner-border spinner-border-sm me-2" />

                                                                    Mengeluarkan...
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <i className="bi bi-box-arrow-right me-2" />

                                                                    Keluarkan
                                                                </>
                                                            )}
                                                        </button>
                                                    ) : (
                                                        <span className="text-muted small">
                                                            <i className="bi bi-lock me-1" />

                                                            Hanya Lihat
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }
                            )}
                        </div>
                    )}
                </div>

                {/* FOOTER */}
                <div className="card-footer bg-transparent border-0 px-4 pb-4">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 text-muted small">
                        <span>
                            Menampilkan{' '}
                            {filteredSessions.length} dari{' '}
                            {sessions.length} perangkat
                        </span>

                        <span>
                            <i className="bi bi-arrow-repeat me-1" />

                            Data diperbarui otomatis
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}