
import {
    useEffect,
    useState,
} from 'react';

import { useLocation } from 'react-router-dom';

import api, {
    getApiBaseUrl,
} from '../../api/axios';

import {
    startIdleSession,
} from '../../utils/idleSession';
import {
    syncAccessSnapshot,
} from '../../utils/accessSession';

const SERVICES = {
    calendar_content: 'Calendar of Content',
    authentication: 'Autentikasi Akun',
    dashboard: 'Dashboard',
    sla: 'Laporan SLA',
    activity_history: 'Riwayat Aktivitas',
    devices: 'Perangkat Online',
    merchandise: 'Merchandise',
    humas: 'Layanan HUMAS',
    borrowing: 'Peminjaman Barang',
    asset_request: 'Request Kop, Amplop & Map',
    directorate_schedule: 'Jadwal Direktorat',
    products: 'Master Barang',
    categories: 'Master Kategori',
    users: 'Manajemen User',
    units: 'Manajemen Unit',
    contacts: 'Kontak & PIC Layanan',
    settings: 'Pengaturan Layanan',
    calendar: 'Kalender',
    recovery: 'Pemulihan Akun',
    account: 'Keamanan Akun',
};

const ACTIONS = {
    result_revision_requested: 'Meminta Revisi Hasil HUMAS',
    result_revision_completed: 'Mengirim Hasil Revisi HUMAS',
    login: 'Login',
    logout: 'Logout',
    exported: 'Export Excel',
    permissions_updated: 'Mengubah Hak Akses User',
    device_force_logout: 'Logout Paksa Perangkat',
    submitted: 'Mengajukan',
    approved: 'Menyetujui',
    rejected: 'Menolak',
    revision_requested: 'Meminta revisi',
    resubmitted: 'Mengirim ulang',
    work_started: 'Memulai proses',
    handed_over: 'Menyerahkan barang',
    returned: 'Menerima pengembalian',
    completed: 'Menyelesaikan',
    items_added: 'Menambahkan barang',
    created: 'Menambahkan data',
    updated: 'Memperbarui data',
    deleted: 'Menghapus data',
    status_updated: 'Mengubah status',
    recovery_decided: 'Memproses pemulihan akun',
    units_synchronized: 'Sinkronisasi unit pengguna',
    profile_updated: 'Memperbarui profil',
    security_updated: 'Memperbarui keamanan akun',
};

const DETAIL_ACTIONS = {
    result_revision_requested: 'Revisi hasil diminta oleh',
    result_revision_completed: 'Hasil revisi dikirim oleh',
    submitted: 'Diajukan oleh',
    approved: 'Disetujui oleh',
    rejected: 'Ditolak oleh',
    revision_requested: 'Revisi diminta oleh',
    resubmitted: 'Diajukan ulang oleh',
    work_started: 'Diproses oleh',
    handed_over: 'Diserahkan oleh',
    returned: 'Pengembalian diterima oleh',
    completed: 'Diselesaikan oleh',
    items_added: 'Barang ditambahkan oleh',
    updated: 'Diperbarui oleh',
};

const ROLES = {
    superadmin: 'Superadmin',
    admin: 'Admin',
    admin_humas: 'Admin HUMAS',
    admin_sekpim: 'Admin SEKPiM',
    user: 'User',
};

function formatDate(value) {
    if (!value) return '-';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '-';
    }

    return date.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }) + ' WIB';
}

function deviceInfo(value) {

    const ua = String(value || '');

    let device = 'Tidak diketahui';

    let browser = 'Tidak diketahui';

    if (/Android/i.test(ua)) {
        device = 'Android';
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
        device = 'iOS / iPadOS';
    } else if (/Windows/i.test(ua)) {
        device = 'Windows';
    } else if (/Macintosh|Mac OS/i.test(ua)) {
        device = 'macOS';
    } else if (/Linux/i.test(ua)) {
        device = 'Linux';
    }

    if (/Edg\/|EdgA\/|EdgiOS\//i.test(ua)) {
        browser = 'Microsoft Edge';
    } else if (/OPR\/|Opera/i.test(ua)) {
        browser = 'Opera';
    } else if (/SamsungBrowser/i.test(ua)) {
        browser = 'Samsung Internet';
    } else if (/Firefox|FxiOS/i.test(ua)) {
        browser = 'Firefox';
    } else if (/Chrome|CriOS/i.test(ua)) {
        browser = 'Chrome';
    } else if (/Safari/i.test(ua)) {
        browser = 'Safari';
    }

    return { device, browser };
}

function getError(error) {
    return (
        error?.response?.data?.message ||
        error?.message ||
        'Data gagal dimuat.'
    );
}

function LoadingRow({ columns }) {
    return (
        <tr>
            <td colSpan={columns} className="text-center py-5">
                <span className="spinner-border spinner-border-sm me-2" />
                Memuat data...
            </td>
        </tr>
    );
}

function EmptyRow({ columns, message }) {
    return (
        <tr>
            <td
                colSpan={columns}
                className="text-center text-muted py-5"
            >
                {message}
            </td>
        </tr>
    );
}

/*
|--------------------------------------------------------------------------
| HEARTBEAT SELURUH PENGGUNA
|--------------------------------------------------------------------------
*/

export function MonitoringHeartbeat() {

    useEffect(() => {

        let busy = false;

        let idleSession = null;

        let disposed = false;

        const controller = new AbortController();

        const heartbeat = async () => {

            if (

                disposed ||

                busy ||

                document.visibilityState !== 'visible' ||

                !localStorage.getItem('admin_token')

            ) {
                return;
            }

            const activity = idleSession?.prepare();

            if (!activity) {
                return;
            }

            busy = true;

            try {

                const requestToken =
                    localStorage.getItem('admin_token');

                const response = await api.post(
                    '/monitoring/heartbeat',
                    activity.payload,
                    {
                        signal: controller.signal,
                    }
                );

                idleSession.acknowledge(activity);

                if (disposed) {
                    return;
                }

                const changed = syncAccessSnapshot(
                    localStorage,
                    requestToken,
                    response?.data?.access
                );

                if (changed) {

                    window.dispatchEvent(
                        new Event('humas:profile:updated')
                    );

                }

            } catch (error) {

                if (

                    !disposed &&

                    error?.code !== 'ERR_CANCELED'

                ) {

                    console.warn(
                        'Heartbeat perangkat gagal.',
                        error?.response?.status
                    );

                }

            } finally {

                busy = false;

            }
        };

        idleSession = startIdleSession({
            apiBaseUrl: getApiBaseUrl(),
            onActivity: heartbeat,
        });

        heartbeat();

        const timer = window.setInterval(
            heartbeat,
            30000
        );

        document.addEventListener(
            'visibilitychange',
            heartbeat
        );

        window.addEventListener(
            'focus',
            heartbeat
        );

        return () => {

            disposed = true;

            idleSession?.stop();

            controller.abort();

            window.clearInterval(timer);

            document.removeEventListener(
                'visibilitychange',
                heartbeat
            );

            window.removeEventListener(
                'focus',
                heartbeat
            );

        };

    }, []);

    return null;
}

/*
|--------------------------------------------------------------------------
| PERANGKAT ONLINE
|--------------------------------------------------------------------------
*/

export function OnlineDevicesPage() {

    const [rows, setRows] = useState([]);

    const [loading, setLoading] = useState(true);

    const [refreshing, setRefreshing] = useState(false);

    const [error, setError] = useState('');

    const [version, setVersion] = useState(0);

    const [lastUpdated, setLastUpdated] = useState(null);

    useEffect(() => {

        let active = true;

        let busy = false;

        const controller = new AbortController();

        const load = async () => {

            if (!active || busy) return;

            busy = true;

            setRefreshing(true);

            try {

                const response = await api.get(
                    '/admin/online-devices',
                    {
                        signal: controller.signal,
                    }
                );

                if (!active) return;

                if (!Array.isArray(response?.data?.data)) {
                    throw new Error('Format perangkat tidak valid.');
                }

                setRows(response.data.data);

                setLastUpdated(new Date());

                setError('');

            } catch (error) {

                if (!active) return;

                setRows([]);

                setError(getError(error));

            } finally {

                busy = false;

                if (active) {

                    setLoading(false);

                    setRefreshing(false);

                }

            }
        };

        load();

        const timer = window.setInterval(() => {

            if (document.visibilityState === 'visible') {

                load();

            }

        }, 30000);

        const onVisibility = () => {

            if (document.visibilityState === 'visible') {

                load();

            }
        };

        document.addEventListener(
            'visibilitychange',
            onVisibility
        );

        return () => {

            active = false;

            controller.abort();

            window.clearInterval(timer);

            document.removeEventListener(
                'visibilitychange',
                onVisibility
            );

        };

    }, [version]);

    return (

        <div className="container-fluid px-0">

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">

                <div>

                    <h2 className="h5 fw-semibold mb-1">
                        Perangkat Online
                    </h2>

                    <p className="small text-muted mb-0">

                        Daftar perangkat yang sedang terhubung
                        dengan sistem.

                    </p>

                </div>

                <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={refreshing}
                    onClick={() =>
                        setVersion((previous) => previous + 1)
                    }
                >

                    <i className="bi bi-arrow-clockwise me-2" />

                    Perbarui

                </button>

            </div>

            {error && (
                <div className="alert alert-danger small">
                    {error}
                </div>
            )}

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

                                </tr>

                            </thead>

                            <tbody>

                                {loading ? (

                                    <LoadingRow columns={7} />

                                ) : rows.length === 0 ? (

                                    <EmptyRow
                                        columns={7}
                                        message="Tidak ada perangkat online yang terdeteksi."
                                    />

                                ) : rows.map((item, index) => {

                                    const info = deviceInfo(
                                        item.user_agent
                                    );

                                    return (

                                        <tr key={item.session_id}>

                                            <td>{index + 1}</td>

                                            <td>

                                                <div className="fw-semibold">
                                                    {item.name}
                                                </div>

                                                <div className="small text-muted">
                                                    {item.username}
                                                </div>

                                                {item.is_current_device && (

                                                    <div className="small text-primary">
                                                        Perangkat ini
                                                    </div>

                                                )}

                                            </td>

                                            <td>
                                                {ROLES[item.role] || item.role}
                                            </td>

                                            <td>{info.device}</td>

                                            <td>{info.browser}</td>

                                            <td className="small">
                                                {item.ip_address || '-'}
                                            </td>

                                            <td>

                                                <span className="text-success fw-semibold small">

                                                    <i className="bi bi-circle-fill me-2"
                                                        style={{ fontSize: 7 }}
                                                    />

                                                    Online

                                                </span>

                                            </td>

                                        </tr>

                                    );

                                })}

                            </tbody>

                        </table>

                    </div>

                </div>

            </div>

            <div className="small text-muted mt-3">

                Diperbarui otomatis setiap 30 detik.

                {lastUpdated && (

                    <>
                        {' '}Terakhir diperbarui:{' '}
                        {formatDate(lastUpdated)}.
                    </>

                )}

            </div>

        </div>

    );
}

/*
|--------------------------------------------------------------------------
| RIWAYAT TINDAKAN SUPERADMIN
|--------------------------------------------------------------------------
*/

export function ActionHistoryPage() {

    const [draft, setDraft] = useState('');

    const [search, setSearch] = useState('');

    const [page, setPage] = useState(1);

    const [version, setVersion] = useState(0);

    const [loading, setLoading] = useState(true);

    const [exporting, setExporting] =
        useState(false);

    const [error, setError] = useState('');

    const [result, setResult] = useState({
        data: [],
        current_page: 1,
        last_page: 1,
        total: 0,
        from: null,
        to: null,
    });

    useEffect(() => {

        let active = true;

        const controller =
            new AbortController();

        const load = async () => {

            setLoading(true);
            setError('');

            try {

                const response = await api.get(
                    '/admin/action-history',
                    {
                        signal: controller.signal,

                        params: {
                            search,
                            page,
                            per_page: 25,
                        },
                    }
                );

                if (!active) return;

                const data =
                    response?.data?.data;

                if (
                    !Array.isArray(data?.data)
                ) {
                    throw new Error(
                        'Format riwayat aktivitas tidak valid.'
                    );
                }

                setResult(data);

            } catch (err) {

                if (!active) return;

                setError(getError(err));

                setResult({
                    data: [],
                    current_page: 1,
                    last_page: 1,
                    total: 0,
                    from: null,
                    to: null,
                });

            } finally {

                if (active) {
                    setLoading(false);
                }
            }
        };

        load();

        return () => {

            active = false;

            controller.abort();
        };

    }, [search, page, version]);

    const exportExcel = async () => {

        if (exporting) return;

        setExporting(true);
        setError('');

        let url = null;

        try {

            const response = await api.get(
                '/admin/action-history/export',
                {
                    params: { search },

                    responseType: 'blob',

                    timeout: 120000,
                }
            );

            url = URL.createObjectURL(
                response.data
            );

            const link =
                document.createElement('a');

            link.href = url;

            link.download =
                'Riwayat_Aktivitas_' +
                new Date()
                    .toISOString()
                    .slice(0, 10) +
                '.xlsx';

            document.body.appendChild(link);

            link.click();

            link.remove();

            setTimeout(
                () => URL.revokeObjectURL(url),
                1000
            );

        } catch (err) {

            let message = getError(err);

            if (
                err.response?.data instanceof Blob
            ) {
                try {

                    const data = JSON.parse(
                        await err.response.data.text()
                    );

                    message =
                        data.message || message;

                } catch {
                    // Keep original error.
                }
            }

            setError(message);

            if (url) {
                URL.revokeObjectURL(url);
            }

        } finally {

            setExporting(false);
        }
    };

    const handleSearch = event => {

        event.preventDefault();

        setPage(1);

        setSearch(draft.trim());

        setVersion(old => old + 1);
    };

    const resetSearch = () => {

        setDraft('');

        setSearch('');

        setPage(1);

        setVersion(old => old + 1);
    };

    return (

        <div className="container-fluid px-0">

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">

                <div>

                    <h2 className="h5 fw-semibold mb-1">
                        Riwayat Aktivitas
                    </h2>

                    <p className="small text-muted mb-0">
                        Riwayat aktivitas pengguna pada sistem
                        HUMAS dan SEKPiM.
                    </p>

                </div>

                <div className="d-flex gap-2">

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        disabled={loading}
                        onClick={() =>
                            setVersion(old => old + 1)
                        }
                    >

                        <i className="bi bi-arrow-clockwise me-2" />

                        Perbarui

                    </button>

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-success"
                        disabled={loading || exporting}
                        onClick={exportExcel}
                    >

                        {exporting ? (

                            <>
                                <span className="spinner-border spinner-border-sm me-2" />
                                Memproses...
                            </>

                        ) : (

                            <>
                                <i className="bi bi-file-earmark-excel me-2" />
                                Export Excel
                            </>

                        )}

                    </button>

                </div>

            </div>

            <div className="card border ui-radius-card mb-3">

                <div className="card-body p-3">

                    <form
                        className="row g-2"
                        onSubmit={handleSearch}
                    >

                        <div className="col-md">

                            <input
                                className="form-control"
                                aria-label="Cari aktivitas"
                                placeholder="Cari nama, username, layanan, aktivitas, kode, atau waktu..."
                                maxLength={200}
                                value={draft}
                                onChange={event =>
                                    setDraft(
                                        event.target.value
                                    )
                                }
                            />

                        </div>

                        {draft && (

                            <div className="col-auto">

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={resetSearch}
                                    aria-label="Reset pencarian"
                                >
                                    <i className="bi bi-x-lg" />
                                </button>

                            </div>

                        )}

                        <div className="col-md-2 d-grid">

                            <button
                                type="submit"
                                className="btn btn-danger"
                                disabled={loading}
                            >

                                <i className="bi bi-search me-2" />

                                Cari

                            </button>

                        </div>

                    </form>

                </div>

            </div>

            {error && (

                <div className="alert alert-danger small">
                    {error}
                </div>

            )}

            <div className="card border ui-radius-card">

                <div className="card-body p-3">

                    <div className="table-responsive">

                        <table className="table table-hover align-middle mb-0">

                            <thead className="table-light">

                                <tr>
                                    <th>No.</th>
                                    <th>Waktu</th>
                                    <th>Pelaksana</th>
                                    <th>Layanan</th>
                                    <th>Aktivitas</th>
                                    <th>Kode / Referensi</th>
                                </tr>

                            </thead>

                            <tbody>

                                {loading ? (

                                    <LoadingRow columns={6} />

                                ) : result.data.length === 0 ? (

                                    <EmptyRow
                                        columns={6}
                                        message="Tidak ada aktivitas yang ditemukan."
                                    />

                                ) : result.data.map(
                                    (item, index) => (

                                        <tr key={item.id}>

                                            <td>
                                                {(result.from || 1) + index}
                                            </td>

                                            <td
                                                className="small"
                                                style={{
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {formatDate(
                                                    item.created_at
                                                )}
                                            </td>

                                            <td>

                                                <div className="fw-semibold">
                                                    {item.actor_name}
                                                </div>

                                                <div className="small text-muted">
                                                    {item.actor_username
                                                        ? '@' + item.actor_username + ' - '
                                                        : ''}

                                                    {ROLES[item.actor_role] ||
                                                        item.actor_role ||
                                                        '-'}
                                                </div>

                                            </td>

                                            <td>

                                                {SERVICES[item.service] ||
                                                    item.service}

                                            </td>

                                            <td>

                                                {ACTIONS[item.action] ||
                                                    item.action}

                                            </td>

                                            <td className="small">

                                                {item.target_code || '-'}

                                            </td>

                                        </tr>
                                    )
                                )}

                            </tbody>

                        </table>

                    </div>

                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3">

                        <span className="small text-muted">

                            Menampilkan {result.from || 0}
                            {' - '}
                            {result.to || 0}
                            {' dari '}
                            {result.total || 0}
                            {' aktivitas'}

                        </span>

                        <div className="d-flex align-items-center gap-2">

                            <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={loading || page <= 1}
                                onClick={() =>
                                    setPage(old =>
                                        Math.max(1, old - 1)
                                    )
                                }
                            >
                                Sebelumnya
                            </button>

                            <span className="small">

                                {page} / {result.last_page || 1}

                            </span>

                            <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={
                                    loading ||
                                    page >= result.last_page
                                }
                                onClick={() =>
                                    setPage(old => old + 1)
                                }
                            >
                                Berikutnya
                            </button>

                        </div>

                    </div>

                </div>

            </div>

        </div>
    );
}


/*
|--------------------------------------------------------------------------
| RIWAYAT PELAKSANA PADA DETAIL PENGAJUAN
|--------------------------------------------------------------------------
*/

export function RequestActionHistory({
    service,
    requestId,
    refreshKey,
}) {

    const [rows, setRows] = useState([]);

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState('');

    const [page, setPage] = useState(1);

    const [lastPage, setLastPage] = useState(1);

    const [version, setVersion] = useState(0);

    useEffect(() => {

        const refresh = () =>
            setVersion((previous) => previous + 1);

        window.addEventListener(
            'humas:notifications:refresh',
            refresh
        );

        return () => {

            window.removeEventListener(
                'humas:notifications:refresh',
                refresh
            );

        };

    }, []);

    useEffect(() => {

        if (!service || !requestId) return;

        let active = true;

        const controller = new AbortController();

        const load = async () => {

            setLoading(true);

            setError('');

            try {

                const response = await api.get(
                    `/monitoring/request-history/${service}/${requestId}`,
                    {
                        signal: controller.signal,
                        params: { page },
                    }
                );

                if (!active) return;

                const data = response?.data?.data;

                if (!Array.isArray(data?.data)) {
                    throw new Error('Format riwayat tidak valid.');
                }

                setRows(data.data);

                setLastPage(data.last_page || 1);

            } catch (error) {

                if (!active) return;

                setRows([]);

                setError(getError(error));

            } finally {

                if (active) {
                    setLoading(false);
                }
            }

        };

        load();

        return () => {

            active = false;

            controller.abort();

        };

    }, [service, requestId, page, version, refreshKey]);

    if (!service || !requestId) return null;

    return (

        <section className="card border ui-radius-card mt-3 mb-4">

            <div className="card-body p-3 p-lg-4">

                <div className="d-flex justify-content-between align-items-center mb-3">

                    <h6 className="fw-semibold mb-0">

                        <i className="bi bi-clock-history me-2" />

                        Riwayat Aktivitas

                    </h6>

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        disabled={loading}
                        onClick={() =>
                            setVersion((previous) => previous + 1)
                        }
                    >
                        <i className="bi bi-arrow-clockwise" />
                        <span className="visually-hidden">
                            Perbarui riwayat
                        </span>
                    </button>

                </div>

                {loading ? (

                    <div className="small text-muted">

                        Memuat riwayat tindakan...

                    </div>

                ) : error ? (

                    <div className="alert alert-warning small mb-0">
                        {error}
                    </div>

                ) : rows.length === 0 ? (

                    <div className="small text-muted">

                        Belum ada catatan pelaksana untuk
                        pengajuan ini.

                    </div>

                ) : (

                    <div>

                        {rows.map((item, index) => (

                            <div
                                key={item.id}
                                className={`d-flex justify-content-between flex-wrap gap-2 py-3 ${
                                    index > 0 ? 'border-top' : ''
                                }`}
                            >

                                <div>

                                    <div className="small text-muted mb-1">

                                        {DETAIL_ACTIONS[item.action] ||
                                            ACTIONS[item.action] ||
                                            item.action}

                                    </div>

                                    <div className="fw-semibold">

                                        {item.actor_name}

                                    </div>

                                    <div className="small text-muted">

                                        {ROLES[item.actor_role] ||
                                            item.actor_role ||
                                            '-'}

                                    </div>

                                </div>

                                <div className="small text-muted">

                                    {formatDate(item.created_at)}

                                </div>

                            </div>

                        ))}

                    </div>

                )}

                {lastPage > 1 && (

                    <div className="d-flex justify-content-end align-items-center gap-2 mt-2">

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            disabled={loading || page <= 1}
                            onClick={() =>
                                setPage((previous) => previous - 1)
                            }
                        >
                            Sebelumnya
                        </button>

                        <span className="small">
                            {page} / {lastPage}
                        </span>

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            disabled={loading || page >= lastPage}
                            onClick={() =>
                                setPage((previous) => previous + 1)
                            }
                        >
                            Berikutnya
                        </button>

                    </div>

                )}

            </div>

        </section>

    );
}

/*
|--------------------------------------------------------------------------
| DETEKSI HALAMAN DETAIL
|--------------------------------------------------------------------------
|
| Memungkinkan panel riwayat ditampilkan pada detail
| approval dan riwayat pemohon tanpa mengganti
| seluruh kode halaman lama.
|
*/

export function RouteRequestActionHistory() {

    const { pathname } = useLocation();

    let service = null;

    let id = null;

    const approval = pathname.match(
        /^\/admin\/(orders|humas-services|borrow-requests)\/(\d+)\/?$/
    );

    const history = pathname.match(
        /^\/(?:admin|user)\/my-requests\/(merchandise|humas|borrowing|directorate_schedule)\/(\d+)\/detail\/?$/
    );

    if (approval) {

        service = {

            orders: 'merchandise',

            'humas-services': 'humas',

            'borrow-requests': 'borrowing',

        }[approval[1]];

        id = approval[2];

    } else if (history) {

        service = history[1];

        id = history[2];

    }

    if (!service || !id) {

        return null;

    }

    return (

        <RequestActionHistory
            key={`${service}-${id}`}
            service={service}
            requestId={id}
        />

    );
}
