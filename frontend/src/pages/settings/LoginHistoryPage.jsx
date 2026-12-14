import {
    useEffect,
    useState,
} from 'react';

import api from '../../api/axios';

const DEFAULT_FILTERS = {
    search: '',
    event: 'all',
    status: 'all',
    start_date: '',
    end_date: '',
};

const STATUS_CONFIG = {

    success: {
        label: 'Berhasil',
        className: 'text-success',
    },

    failed: {
        label: 'Gagal',
        className: 'text-danger',
    },

    blocked: {
        label: 'Dibatasi',
        className: 'text-danger',
    },

    invalid: {
        label: 'Tidak Valid',
        className: 'text-warning-emphasis',
    },

    error: {
        label: 'Error Server',
        className: 'text-danger',
    },

};

const ROLE_LABELS = {

    superadmin: 'Superadmin',

    admin: 'Admin',

    admin_humas: 'Admin HUMAS',

    admin_sekpim: 'Admin SEKPiM',

    user: 'User',

};

function getDeviceInfo(userAgent) {

    const ua = String(userAgent || '');

    if (!ua) {
        return 'Tidak diketahui';
    }

    let os = 'Perangkat lain';

    if (/Android/i.test(ua)) {

        os = 'Android';

    } else if (/iPhone|iPad|iPod/i.test(ua)) {

        os = 'iOS / iPadOS';

    } else if (/Windows/i.test(ua)) {

        os = 'Windows';

    } else if (/Macintosh|Mac OS X/i.test(ua)) {

        os = 'macOS';

    } else if (/Linux/i.test(ua)) {

        os = 'Linux';

    }

    let browser = 'Browser lain';

    if (/Edg\/|EdgA\/|EdgiOS\//i.test(ua)) {

        browser = 'Edge';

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

    return `${os} • ${browser}`;
}

function formatDate(value) {

    const date = new Date(value);

    if (
        !value ||
        Number.isNaN(date.getTime())
    ) {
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

function getErrorMessage(error) {

    const errors =
        error?.response?.data?.errors;

    const first = errors

        ? Object.values(errors)
            .flat()
            .find(Boolean)

        : null;

    return (
        first ||
        error?.response?.data?.message ||
        error?.message ||
        'Riwayat login gagal dimuat.'
    );
}

export default function LoginHistoryPage() {

    const [draft, setDraft] =
        useState({ ...DEFAULT_FILTERS });

    const [filters, setFilters] =
        useState({ ...DEFAULT_FILTERS });

    const [records, setRecords] =
        useState([]);

    const [page, setPage] =
        useState(1);

    const [perPage, setPerPage] =
        useState(25);

    const [pagination, setPagination] =
        useState({
            total: 0,
            from: null,
            to: null,
            current_page: 1,
            last_page: 1,
        });

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState('');

    const [refreshVersion, setRefreshVersion] =
        useState(0);

    useEffect(() => {

        const controller =
            new AbortController();

        let active = true;

        const load = async () => {

            setLoading(true);
            setError('');

            try {

                const response = await api.get(
                    '/admin/login-history',
                    {
                        signal: controller.signal,

                        params: {

                            ...filters,

                            page,

                            per_page: perPage,

                        },
                    }
                );

                if (!active) return;

                const payload =
                    response?.data?.data;

                if (
                    !Array.isArray(payload?.data)
                ) {

                    throw new Error(
                        'Format riwayat login tidak valid.'
                    );

                }

                setRecords(payload.data);

                setPagination({

                    total:
                        payload.total || 0,

                    from:
                        payload.from ?? null,

                    to:
                        payload.to ?? null,

                    current_page:
                        payload.current_page || 1,

                    last_page:
                        payload.last_page || 1,

                });

            } catch (err) {

                if (!active) return;

                setRecords([]);

                setPagination({
                    total: 0,
                    from: null,
                    to: null,
                    current_page: 1,
                    last_page: 1,
                });

                setError(
                    getErrorMessage(err)
                );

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

    }, [
        filters,
        page,
        perPage,
        refreshVersion,
    ]);

    const changeFilter = (event) => {

        const { name, value } =
            event.target;

        setDraft((previous) => ({

            ...previous,

            [name]: value,

        }));

    };

    const applyFilters = (event) => {

        event.preventDefault();

        setPage(1);

        setFilters({ ...draft });

    };

    const resetFilters = () => {

        setDraft({
            ...DEFAULT_FILTERS,
        });

        setFilters({
            ...DEFAULT_FILTERS,
        });

        setPage(1);

    };

    return (

        <div className="container-fluid px-0">

            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">

                <div>

                    <h2 className="h5 fw-semibold mb-1">
                        Riwayat Login
                    </h2>

                    <p className="text-muted small mb-0">

                        Pantau aktivitas autentikasi akun
                        HUMAS dan SEKPiM.

                    </p>

                </div>

                <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    disabled={loading}
                    onClick={() =>
                        setRefreshVersion(
                            (previous) => previous + 1
                        )
                    }
                >

                    <i className="bi bi-arrow-clockwise me-2" />

                    Perbarui

                </button>

            </div>

            <div className="card border ui-radius-card mb-3">

                <div className="card-body p-3">

                    <form onSubmit={applyFilters}>

                        <div className="row g-3">

                            <div className="col-lg-4 col-md-6">

                                <label
                                    htmlFor="login-history-search"
                                    className="form-label small fw-semibold"
                                >
                                    Pencarian
                                </label>

                                <input
                                    id="login-history-search"
                                    className="form-control"
                                    name="search"
                                    value={draft.search}
                                    onChange={changeFilter}
                                    placeholder="Nama, username, atau IP..."
                                    maxLength={100}
                                />

                            </div>

                            <div className="col-lg-4 col-md-6">

                                <label
                                    htmlFor="login-history-event"
                                    className="form-label small fw-semibold"
                                >
                                    Aktivitas
                                </label>

                                <select
                                    id="login-history-event"
                                    className="form-select"
                                    name="event"
                                    value={draft.event}
                                    onChange={changeFilter}
                                >

                                    <option value="all">
                                        Semua Aktivitas
                                    </option>

                                    <option value="login">
                                        Login
                                    </option>

                                    <option value="logout">
                                        Logout
                                    </option>

                                </select>

                            </div>

                            <div className="col-lg-4 col-md-6">

                                <label
                                    htmlFor="login-history-status"
                                    className="form-label small fw-semibold"
                                >
                                    Status
                                </label>

                                <select
                                    id="login-history-status"
                                    className="form-select"
                                    name="status"
                                    value={draft.status}
                                    onChange={changeFilter}
                                >

                                    <option value="all">
                                        Semua Status
                                    </option>

                                    {Object.entries(
                                        STATUS_CONFIG
                                    ).map(([key, item]) => (

                                        <option
                                            key={key}
                                            value={key}
                                        >
                                            {item.label}
                                        </option>

                                    ))}

                                </select>

                            </div>

                            <div className="col-lg-4 col-md-6">

                                <label
                                    htmlFor="login-history-start"
                                    className="form-label small fw-semibold"
                                >
                                    Dari Tanggal
                                </label>

                                <input
                                    id="login-history-start"
                                    type="date"
                                    className="form-control"
                                    name="start_date"
                                    value={draft.start_date}
                                    onChange={changeFilter}
                                    max={draft.end_date || undefined}
                                    required={Boolean(draft.end_date)}
                                />

                            </div>

                            <div className="col-lg-4 col-md-6">

                                <label
                                    htmlFor="login-history-end"
                                    className="form-label small fw-semibold"
                                >
                                    Sampai Tanggal
                                </label>

                                <input
                                    id="login-history-end"
                                    type="date"
                                    className="form-control"
                                    name="end_date"
                                    value={draft.end_date}
                                    onChange={changeFilter}
                                    min={draft.start_date || undefined}
                                />

                            </div>

                            <div className="col-lg-4 d-flex align-items-end gap-2">

                                <button
                                    type="submit"
                                    className="btn btn-danger"
                                    disabled={loading}
                                >

                                    <i className="bi bi-funnel me-2" />

                                    Terapkan

                                </button>

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    disabled={loading}
                                    onClick={resetFilters}
                                >
                                    Reset
                                </button>

                            </div>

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

                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">

                        <div className="small text-muted">

                            Total data: {' '}

                            <strong>
                                {pagination.total}
                            </strong>

                        </div>

                        <div className="d-flex align-items-center gap-2">

                            <label
                                htmlFor="login-history-limit"
                                className="small text-muted"
                            >
                                Tampilkan
                            </label>

                            <select
                                id="login-history-limit"
                                className="form-select form-select-sm w-auto"
                                value={perPage}
                                disabled={loading}
                                onChange={(event) => {

                                    setPerPage(
                                        Number(event.target.value)
                                    );

                                    setPage(1);

                                }}
                            >

                                {[10, 25, 50, 100].map(
                                    (number) => (

                                        <option
                                            key={number}
                                            value={number}
                                        >
                                            {number}
                                        </option>

                                    )
                                )}

                            </select>

                        </div>

                    </div>

                    <div className="table-responsive">

                        <table className="table table-hover align-middle mb-0">

                            <thead className="table-light">

                                <tr>
                                    <th>No.</th>
                                    <th>Waktu</th>
                                    <th>Pengguna</th>
                                    <th>Perangkat</th>
                                    <th>Alamat IP</th>
                                    <th>Aktivitas</th>
                                    <th>Status</th>
                                </tr>

                            </thead>

                            <tbody>

                                {loading ? (

                                    <tr>

                                        <td
                                            colSpan={7}
                                            className="text-center py-5"
                                        >

                                            <span className="spinner-border spinner-border-sm me-2" />

                                            Memuat riwayat login...

                                        </td>

                                    </tr>

                                ) : records.length === 0 ? (

                                    <tr>

                                        <td
                                            colSpan={7}
                                            className="text-center text-muted py-5"
                                        >

                                            Tidak ada riwayat login ditemukan.

                                        </td>

                                    </tr>

                                ) : records.map((item, index) => {

                                    const status =
                                        STATUS_CONFIG[item.status] ||
                                        {
                                            label: item.status || '-',
                                            className: 'text-muted',
                                        };

                                    return (

                                        <tr key={item.id}>

                                            <td>

                                                {(pagination.from || 1) + index}

                                            </td>

                                            <td
                                                className="small"
                                                style={{
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >

                                                {formatDate(item.created_at)}

                                            </td>

                                            <td>

                                                <div className="fw-semibold">

                                                    {item.name ||
                                                        item.username ||
                                                        'Tidak diketahui'}

                                                </div>

                                                <div className="small text-muted">

                                                    {item.username || '-'}

                                                </div>

                                                {item.role && (

                                                    <div className="small text-muted">

                                                        {ROLE_LABELS[item.role] ||
                                                            item.role}

                                                    </div>

                                                )}

                                            </td>

                                            <td
                                                className="small"
                                                title={item.user_agent || ''}
                                            >

                                                {getDeviceInfo(item.user_agent)}

                                            </td>

                                            <td className="small">

                                                {item.ip_address || '-'}

                                            </td>

                                            <td>

                                                {item.event === 'logout'
                                                    ? 'Logout'
                                                    : 'Login'}

                                            </td>

                                            <td>

                                                <div className={`small fw-semibold ${status.className}`}>

                                                    {status.label}

                                                </div>

                                                <div className="small text-muted">

                                                    HTTP {item.http_status}

                                                </div>

                                            </td>

                                        </tr>

                                    );

                                })}

                            </tbody>

                        </table>

                    </div>

                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 pt-3">

                        <div className="small text-muted">

                            Menampilkan {pagination.from || 0}
                            {' '}-{' '}
                            {pagination.to || 0}
                            {' '}dari{' '}
                            {pagination.total} data

                        </div>

                        <div className="d-flex align-items-center gap-2">

                            <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={loading || page <= 1}
                                onClick={() =>
                                    setPage((previous) =>
                                        Math.max(1, previous - 1)
                                    )
                                }
                            >

                                <i className="bi bi-chevron-left" />

                            </button>

                            <span className="small">

                                {pagination.current_page}
                                {' / '}
                                {pagination.last_page}

                            </span>

                            <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={
                                    loading ||
                                    page >= pagination.last_page
                                }
                                onClick={() =>
                                    setPage((previous) =>
                                        previous + 1
                                    )
                                }
                            >

                                <i className="bi bi-chevron-right" />

                            </button>

                        </div>

                    </div>

                </div>

            </div>

            <div className="small text-muted mt-3">

                <i className="bi bi-shield-lock me-2" />

                Riwayat autentikasi hanya dapat dilihat
                oleh Superadmin. Informasi perangkat
                merupakan hasil identifikasi User-Agent.

            </div>

        </div>

    );
}
