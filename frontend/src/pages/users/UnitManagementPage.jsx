import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import api from '../../api/axios';

import {
    getStoredUser,
    hasPermission,
} from '../../components/ProtectedRoute';

import {
    showConfirmAlert,
    showErrorAlert,
    showSuccessAlert,
} from '../../utils/sweetAlert';

const ENDPOINT = '/admin/organizational-units';

const EMPTY_FORM = {
    name: '',
    is_active: true,
};

const getErrorMessage = (error) => {
    const errors = error?.response?.data?.errors;

    if (errors && typeof errors === 'object') {
        const firstError = Object.values(errors)
            .flat()
            .find(
                (value) =>
                    typeof value === 'string'
            );

        if (firstError) {
            return firstError;
        }
    }

    return (
        error?.response?.data?.message ||
        error?.message ||
        'Terjadi kesalahan saat memproses data unit.'
    );
};

const normalizeName = (value) =>
    String(value || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();

/*
|--------------------------------------------------------------------------
| SINKRONISASI UNIT PENGGUNA
|--------------------------------------------------------------------------
*/

function UnitSynchronization({ disabled }) {

    const [open, setOpen] = useState(false);
    const [rows, setRows] = useState([]);
    const [selected, setSelected] = useState([]);
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const syncEndpoint =
        `${ENDPOINT}/sync-users`;

    const statusLabels = {
        matched: 'Cocok',
        empty: 'Unit belum diisi',
        not_found: 'Unit tidak ditemukan',
        inactive: 'Unit nonaktif',
        ambiguous: 'Nama unit tidak unik',
    };

    const loadPreview = async () => {

        setLoading(true);
        setError('');
        setSelected([]);

        try {

            const response = await api.get(
                syncEndpoint
            );

            const data = response?.data?.data;

            if (!Array.isArray(data?.rows)) {
                throw new Error(
                    'Format data sinkronisasi tidak valid.'
                );
            }

            setRows(data.rows);
            setSummary(data.summary);

            setSelected(
                data.rows
                    .filter((row) =>
                        row.status === 'matched'
                    )
                    .slice(0, 100)
                    .map((row) => row.user_id)
            );

        } catch (err) {

            setRows([]);
            setSummary(null);
            setError(getErrorMessage(err));

        } finally {

            setLoading(false);

        }
    };

    const togglePanel = () => {

        if (open) {
            setOpen(false);
            return;
        }

        setOpen(true);
        loadPreview();

    };

    const toggleSelected = (id) => {

        setSelected((previous) => {

            if (previous.includes(id)) {
                return previous.filter(
                    (value) => value !== id
                );
            }

            if (previous.length >= 100) {
                return previous;
            }

            return [...previous, id];

        });

    };

    const applySync = async () => {

        if (
            saving ||
            loading ||
            disabled ||
            !selected.length
        ) {
            return;
        }

        const targets = rows
            .filter((row) =>
                row.status === 'matched' &&
                selected.includes(row.user_id)
            )
            .map((row) => ({
                user_id: row.user_id,
                unit_id: row.unit_id,
                legacy_name: row.legacy_name,
            }));

        if (!targets.length) return;

        const confirmation =
            await showConfirmAlert({

                title: 'Sinkronkan unit pengguna?',

                text:
                    `${targets.length} pengguna akan ` +
                    'dihubungkan dengan master unit. ' +
                    'Data yang sudah terhubung tidak akan diubah.',

                icon: 'question',

                confirmButtonText: 'Ya, sinkronkan',

                cancelButtonText: 'Batal',

            });

        if (!confirmation?.isConfirmed) {
            return;
        }

        setSaving(true);
        setError('');

        try {

            const response = await api.post(
                syncEndpoint,
                {
                    users: targets,
                }
            );

            if (response?.data?.success !== true) {
                throw new Error(
                    response?.data?.message ||
                    'Sinkronisasi gagal.'
                );
            }

            const result = response.data.data;

            const skipped =
                result?.skipped?.length || 0;

            await loadPreview();

            await showSuccessAlert(
                'Sinkronisasi selesai',

                `${result?.updated || 0} pengguna berhasil ` +
                `disinkronkan. ${skipped} pengguna dilewati. ` +
                'Periksa kembali daftar terbaru.'
            );

        } catch (err) {

            await showErrorAlert(
                'Sinkronisasi gagal',
                getErrorMessage(err)
            );

        } finally {

            setSaving(false);

        }
    };

    const busy =
        loading || saving || disabled;

    return (

        <div className="card shadow-sm border ui-radius-card mb-3">

            <div className="card-body p-3">

                <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">

                    <div>

                        <h6 className="fw-bold mb-1">

                            <i className="bi bi-arrow-repeat me-2" />

                            Sinkronisasi Unit Pengguna

                        </h6>

                        <p className="small text-muted mb-0">

                            Hubungkan unit pengguna lama dengan master data.

                        </p>

                    </div>

                    <button
                        type="button"
                        className="btn btn-outline-danger btn-sm"
                        onClick={togglePanel}
                        disabled={busy}
                    >
                        {open
                            ? 'Tutup Pemeriksaan'
                            : 'Periksa Unit Pengguna'}
                    </button>

                </div>

                {open && (

                    <div className="mt-3">

                        <hr />

                        {error && (

                            <div className="alert alert-danger">
                                {error}
                            </div>

                        )}

                        {loading ? (

                            <div className="text-center py-4">

                                <span className="spinner-border spinner-border-sm text-danger me-2" />

                                Memeriksa unit pengguna...

                            </div>

                        ) : (

                            <>

                                {summary && (

                                    <div className="row g-2 mb-3">

                                        {[
                                            ['Belum Terhubung', summary.unlinked],
                                            ['Dapat Disinkronkan', summary.matched],
                                            ['Perlu Penetapan Manual', summary.manual],
                                        ].map(([label, value]) => (

                                            <div
                                                className="col-md-4"
                                                key={label}
                                            >

                                                <div className="border ui-radius-panel p-3">

                                                    <div className="small text-muted">
                                                        {label}
                                                    </div>

                                                    <div className="h4 fw-bold mb-0 mt-1">
                                                        {value || 0}
                                                    </div>

                                                </div>

                                            </div>

                                        ))}

                                    </div>

                                )}

                                <div className="d-flex flex-wrap align-items-center gap-2 mb-3">

                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-secondary"
                                        disabled={busy}
                                        onClick={loadPreview}
                                    >
                                        <i className="bi bi-arrow-clockwise me-1" />
                                        Periksa Ulang
                                    </button>

                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-secondary"
                                        disabled={busy || !summary?.matched}
                                        onClick={() => setSelected(
                                            rows
                                                .filter((row) =>
                                                    row.status === 'matched'
                                                )
                                                .slice(0, 100)
                                                .map((row) => row.user_id)
                                        )}
                                    >
                                        Pilih yang Cocok
                                    </button>

                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-secondary"
                                        disabled={busy || !selected.length}
                                        onClick={() => setSelected([])}
                                    >
                                        Batalkan Pilihan
                                    </button>

                                    <span className="small text-muted">
                                        {selected.length} pengguna dipilih.
                                    </span>

                                </div>

                                {!error && (

                                    <div
                                        className="table-responsive border ui-radius-panel"
                                        style={{ maxHeight: 480 }}
                                    >

                                        <table className="table table-hover align-middle mb-0">

                                            <thead className="table-light sticky-top">

                                                <tr>
                                                    <th>Pilih</th>
                                                    <th>Pengguna</th>
                                                    <th>Unit Lama</th>
                                                    <th>Master Unit</th>
                                                    <th>Status</th>
                                                </tr>

                                            </thead>

                                            <tbody>

                                                {rows.length === 0 && (

                                                    <tr>

                                                        <td
                                                            colSpan={5}
                                                            className="text-center text-muted py-4"
                                                        >

                                                            Tidak ada pengguna yang belum terhubung.

                                                        </td>

                                                    </tr>

                                                )}

                                                {rows.map((row) => (

                                                    <tr key={row.user_id}>

                                                        <td>

                                                            <input
                                                                type="checkbox"
                                                                className="form-check-input"
                                                                checked={selected.includes(row.user_id)}
                                                                disabled={
                                                                    busy ||
                                                                    row.status !== 'matched' ||
                                                                    (
                                                                        selected.length >= 100 &&
                                                                        !selected.includes(row.user_id)
                                                                    )
                                                                }
                                                                aria-label={`Pilih ${row.name}`}
                                                                onChange={() =>
                                                                    toggleSelected(row.user_id)
                                                                }
                                                            />

                                                        </td>

                                                        <td>

                                                            <div className="fw-semibold">
                                                                {row.name}
                                                            </div>

                                                            <div className="small text-muted">
                                                                {row.username}
                                                            </div>

                                                        </td>

                                                        <td>

                                                            {row.legacy_name || '-'}

                                                        </td>

                                                        <td>

                                                            {row.unit_name || '-'}

                                                        </td>

                                                        <td>

                                                            <span className={`small ${
                                                                row.status === 'matched'
                                                                    ? 'text-success'
                                                                    : 'text-warning-emphasis'
                                                            }`}>

                                                                {statusLabels[row.status] ||
                                                                    'Perlu pemeriksaan'}

                                                            </span>

                                                        </td>

                                                    </tr>

                                                ))}

                                            </tbody>

                                        </table>

                                    </div>

                                )}

                                <div className="small text-muted mt-3">

                                    Sistem hanya mencocokkan nama unit yang sama,
                                    dengan mengabaikan huruf kapital dan spasi berlebih.
                                    Maksimal 100 pengguna per proses.

                                    Pengguna yang tidak cocok harus ditetapkan
                                    melalui Edit Profil User.

                                </div>

                                <button
                                    type="button"
                                    className="btn btn-danger mt-3"
                                    disabled={
                                        busy ||
                                        !selected.length ||
                                        Boolean(error)
                                    }
                                    onClick={applySync}
                                >

                                    <i className="bi bi-arrow-repeat me-2" />

                                    {saving
                                        ? 'Memproses...'
                                        : `Sinkronkan ${selected.length} Pengguna`}

                                </button>

                            </>

                        )}

                    </div>

                )}

            </div>

        </div>

    );
}

export default function UnitManagementPage() {

    const currentUser = getStoredUser();

    const canView = hasPermission(
        currentUser,
        'units.view'
    );

    const canManage = hasPermission(
        currentUser,
        'units.manage'
    );

    const [units, setUnits] = useState([]);

    const [search, setSearch] = useState('');

    const [statusFilter, setStatusFilter] =
        useState('all');

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [processingId, setProcessingId] =
        useState(null);

    const [error, setError] =
        useState('');

    const [formOpen, setFormOpen] =
        useState(false);

    const [editingId, setEditingId] =
        useState(null);

    const [form, setForm] =
        useState({ ...EMPTY_FORM });

    const [formError, setFormError] =
        useState('');

    /*
    |--------------------------------------------------------------------------
    | LOAD MASTER UNIT
    |--------------------------------------------------------------------------
    */

    const loadUnits = useCallback(async () => {

        if (!canView) {
            setLoading(false);
            return;
        }

        setLoading(true);
        setError('');

        try {

            const response =
                await api.get(ENDPOINT);

            const records =
                response?.data?.data;

            if (!Array.isArray(records)) {
                throw new Error(
                    'Format data master unit tidak valid.'
                );
            }

            setUnits(records);

        } catch (err) {

            setError(
                getErrorMessage(err)
            );

        } finally {

            setLoading(false);

        }

    }, [canView]);

    useEffect(() => {
        loadUnits();
    }, [loadUnits]);

    /*
    |--------------------------------------------------------------------------
    | FILTER DATA
    |--------------------------------------------------------------------------
    */

    const filteredUnits = useMemo(() => {

        const keyword = search
            .trim()
            .toLowerCase();

        return units
            .filter((unit) => {

                const matchesSearch =
                    String(unit.name || '')
                        .toLowerCase()
                        .includes(keyword);

                const matchesStatus =
                    statusFilter === 'all' ||
                    (
                        statusFilter === 'active' &&
                        unit.is_active
                    ) ||
                    (
                        statusFilter === 'inactive' &&
                        !unit.is_active
                    );

                return (
                    matchesSearch &&
                    matchesStatus
                );

            })
            .sort((a, b) =>
                String(a.name).localeCompare(
                    String(b.name),
                    'id'
                )
            );

    }, [
        units,
        search,
        statusFilter,
    ]);

    /*
    |--------------------------------------------------------------------------
    | RINGKASAN UNIT
    |--------------------------------------------------------------------------
    */

    const summary = useMemo(() => {

        const active = units.filter(
            (unit) => unit.is_active
        ).length;

        return {
            total: units.length,
            active,
            inactive: units.length - active,
        };

    }, [units]);

    const busy =
        saving || processingId !== null;

    /*
    |--------------------------------------------------------------------------
    | FORM TAMBAH UNIT
    |--------------------------------------------------------------------------
    */

    const openCreateForm = () => {

        if (!canManage) return;

        setEditingId(null);

        setForm({
            ...EMPTY_FORM,
        });

        setFormError('');
        setFormOpen(true);

    };

    /*
    |--------------------------------------------------------------------------
    | FORM EDIT UNIT
    |--------------------------------------------------------------------------
    */

    const openEditForm = (unit) => {

        if (!canManage) return;

        setEditingId(unit.id);

        setForm({
            name: unit.name || '',
            is_active: Boolean(unit.is_active),
        });

        setFormError('');
        setFormOpen(true);

    };

    const closeForm = () => {

        if (saving) {
            return;
        }

        setFormOpen(false);
        setEditingId(null);
        setFormError('');

        setForm({
            ...EMPTY_FORM,
        });

    };

    /*
    |--------------------------------------------------------------------------
    | SIMPAN UNIT
    |--------------------------------------------------------------------------
    */

    const handleSubmit = async (event) => {

        event.preventDefault();

        if (!canManage) return;

        if (busy) {
            return;
        }

        setFormError('');

        const name = normalizeName(
            form.name
        );

        if (name.length < 2) {

            setFormError(
                'Nama unit minimal dua karakter.'
            );

            return;
        }

        if (name.length > 150) {

            setFormError(
                'Nama unit maksimal 150 karakter.'
            );

            return;
        }

        const duplicate = units.some(
            (unit) =>
                Number(unit.id) !==
                    Number(editingId) &&
                normalizeName(unit.name) ===
                    name
        );

        if (duplicate) {

            setFormError(
                'Nama unit sudah terdaftar.'
            );

            return;
        }

        setSaving(true);

        try {

            const payload = {
                name,
                is_active: Boolean(
                    form.is_active
                ),
            };

            const response =
                editingId !== null

                    ? await api.put(
                        `${ENDPOINT}/${editingId}`,
                        payload
                    )

                    : await api.post(
                        ENDPOINT,
                        payload
                    );

            if (response?.data?.success !== true) {
                throw new Error(
                    response?.data?.message ||
                    'Data unit gagal disimpan.'
                );
            }

            const message =
                response?.data?.message ||
                'Data unit berhasil disimpan.';

            setFormOpen(false);
            setEditingId(null);
            setFormError('');

            setForm({
                ...EMPTY_FORM,
            });

            await loadUnits();

            await showSuccessAlert(
                'Berhasil',
                message
            );

        } catch (err) {

            setFormError(
                getErrorMessage(err)
            );

        } finally {

            setSaving(false);

        }

    };

    /*
    |--------------------------------------------------------------------------
    | AKTIF / NONAKTIF UNIT
    |--------------------------------------------------------------------------
    */

    const handleToggleStatus = async (unit) => {

        if (!canManage) return;

        if (busy || formOpen) {
            return;
        }

        const nextStatus =
            !unit.is_active;

        const confirmation =
            await showConfirmAlert({

                title: nextStatus
                    ? 'Aktifkan unit?'
                    : 'Nonaktifkan unit?',

                text: nextStatus
                    ? `${unit.name} akan tersedia kembali pada dropdown unit.`
                    : `${unit.name} tidak dapat dipilih untuk akun baru. Data lama tetap dipertahankan.`,

                confirmButtonText: nextStatus
                    ? 'Ya, aktifkan'
                    : 'Ya, nonaktifkan',

                cancelButtonText: 'Batal',

                icon: 'warning',

                confirmButtonColor:
                    nextStatus
                        ? '#198754'
                        : '#dc2626',
            });

        if (!confirmation?.isConfirmed) {
            return;
        }

        setProcessingId(unit.id);

        try {

            const response =
                await api.patch(
                    `${ENDPOINT}/${unit.id}/status`,
                    {
                        is_active: nextStatus,
                    }
                );

            if (response?.data?.success !== true) {
                throw new Error(
                    response?.data?.message ||
                    'Status unit gagal diperbarui.'
                );
            }

            await loadUnits();

            await showSuccessAlert(
                'Berhasil',
                response?.data?.message ||
                'Status unit berhasil diperbarui.'
            );

        } catch (err) {

            await showErrorAlert(
                'Gagal',
                getErrorMessage(err)
            );

        } finally {

            setProcessingId(null);

        }

    };

    /*
    |--------------------------------------------------------------------------
    | AKSES HALAMAN
    |--------------------------------------------------------------------------
    */

    if (!canView) {

        return (
            <div className="alert alert-warning">
                Anda tidak memiliki izin
                mengakses master unit.
            </div>
        );

    }

    /*
    |--------------------------------------------------------------------------
    | RENDER
    |--------------------------------------------------------------------------
    */

    return (
        <div className="container-fluid px-0">

            {/* HEADER */}

            <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-3">

                <div>
                    <h2 className="h5 fw-semibold mb-1">
                        Manajemen Unit
                    </h2>

                    <p className="small text-muted mb-0">
                        Kelola master unit kerja dan program studi.
                    </p>
                </div>

                <button
                    type="button"
                    className="btn btn-danger btn-sm px-3 py-2"
                    onClick={openCreateForm}
                    disabled={
                        !canManage ||
                        loading ||
                        busy ||
                        formOpen
                    }
                >
                    <i className="bi bi-plus-lg me-2" />
                    Tambah Unit
                </button>

            </div>

            {/* ERROR */}

            {error && (
                <div
                    className="alert alert-danger"
                    role="alert"
                >
                    <div className="d-flex align-items-center justify-content-between gap-2">

                        <span>{error}</span>

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={loadUnits}
                            disabled={busy || loading}
                        >
                            Coba Lagi
                        </button>

                    </div>
                </div>
            )}

            {currentUser?.role === 'superadmin' && (
                <UnitSynchronization
                    disabled={busy || loading || formOpen}
                />
            )}

            {/* FORM TAMBAH / EDIT */}

            {formOpen && (

                <section className="card border shadow-sm ui-radius-card mb-3">

                    <div className="card-body p-3 p-lg-4">

                        <div className="d-flex justify-content-between align-items-center mb-3">

                            <h3 className="h6 fw-semibold mb-0">
                                {editingId === null
                                    ? 'Tambah Unit Baru'
                                    : 'Edit Unit'}
                            </h3>

                            <button
                                type="button"
                                className="btn-close"
                                aria-label="Tutup formulir"
                                onClick={closeForm}
                                disabled={saving}
                            />

                        </div>

                        {formError && (
                            <div
                                className="alert alert-danger small"
                                role="alert"
                            >
                                {formError}
                            </div>
                        )}

                        <form onSubmit={handleSubmit}>

                            <div className="mb-3">

                                <label
                                    htmlFor="unit-name"
                                    className="form-label fw-semibold small"
                                >
                                    Nama Unit / Program Studi
                                    <span className="text-danger ms-1">
                                        *
                                    </span>
                                </label>

                                <input
                                    id="unit-name"
                                    type="text"
                                    className="form-control"
                                    placeholder="Masukkan nama unit"
                                    value={form.name}
                                    onChange={(event) => {

                                        setForm(
                                            (previous) => ({
                                                ...previous,
                                                name: event.target.value,
                                            })
                                        );

                                        setFormError('');

                                    }}
                                    maxLength={150}
                                    disabled={saving}
                                    autoFocus
                                    required
                                />

                                <div className="form-text">
                                    Nama unit akan disimpan
                                    menggunakan huruf kapital.
                                </div>

                            </div>

                            <div className="form-check form-switch mb-4">

                                <input
                                    id="unit-active"
                                    type="checkbox"
                                    className="form-check-input"
                                    role="switch"
                                    checked={form.is_active}
                                    onChange={(event) =>
                                        setForm(
                                            (previous) => ({
                                                ...previous,
                                                is_active:
                                                    event.target.checked,
                                            })
                                        )
                                    }
                                    disabled={saving}
                                />

                                <label
                                    htmlFor="unit-active"
                                    className="form-check-label"
                                >
                                    Unit Aktif
                                </label>

                            </div>

                            <div className="d-flex justify-content-end gap-2">

                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary px-3"
                                    onClick={closeForm}
                                    disabled={saving}
                                >
                                    Batal
                                </button>

                                <button
                                    type="submit"
                                    className="btn btn-sm btn-danger px-3"
                                    disabled={
                                        saving ||
                                        !form.name.trim()
                                    }
                                >
                                    {saving && (
                                        <span className="spinner-border spinner-border-sm me-2" />
                                    )}

                                    {saving
                                        ? 'Menyimpan...'
                                        : 'Simpan Unit'}
                                </button>

                            </div>

                        </form>

                    </div>

                </section>

            )}

            {/* TABEL MASTER UNIT */}

            <section className="card border shadow-sm ui-radius-card">

                <div className="card-body p-3">

                    {/* FILTER */}

                    <div className="row g-3 align-items-end mb-3">

                        <div className="col-lg-6">

                            <label
                                htmlFor="search-unit"
                                className="form-label small fw-semibold"
                            >
                                Cari Unit
                            </label>

                            <div className="input-group">

                                <span className="input-group-text bg-white">
                                    <i className="bi bi-search" />
                                </span>

                                <input
                                    id="search-unit"
                                    type="search"
                                    className="form-control"
                                    placeholder="Cari nama unit..."
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(
                                            event.target.value
                                        )
                                    }
                                />

                            </div>

                        </div>

                        <div className="col-md-7 col-lg-3">

                            <label
                                htmlFor="unit-status-filter"
                                className="form-label small fw-semibold"
                            >
                                Status
                            </label>

                            <select
                                id="unit-status-filter"
                                className="form-select"
                                value={statusFilter}
                                onChange={(event) =>
                                    setStatusFilter(
                                        event.target.value
                                    )
                                }
                            >
                                <option value="all">
                                    Semua Status
                                </option>

                                <option value="active">
                                    Aktif
                                </option>

                                <option value="inactive">
                                    Nonaktif
                                </option>
                            </select>

                        </div>

                        <div className="col-md-5 col-lg-3">

                            <div className="d-flex gap-2 justify-content-lg-end">

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => {
                                        setSearch('');
                                        setStatusFilter('all');
                                    }}
                                >
                                    Reset
                                </button>

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={loadUnits}
                                    disabled={
                                        loading ||
                                        busy
                                    }
                                    title="Muat ulang"
                                    aria-label="Muat ulang data unit"
                                >
                                    <i className="bi bi-arrow-clockwise" />
                                </button>

                            </div>

                        </div>

                    </div>

                    {/* SUMMARY */}

                    <div className="d-flex flex-wrap gap-3 small text-muted mb-3">

                        <span>
                            Total: <strong>{summary.total}</strong>
                        </span>

                        <span>
                            Aktif: <strong className="text-success">
                                {summary.active}
                            </strong>
                        </span>

                        <span>
                            Nonaktif: <strong>
                                {summary.inactive}
                            </strong>
                        </span>

                    </div>

                    {/* LOADING / TABLE */}

                    {loading ? (

                        <div className="text-center py-5">

                            <div
                                className="spinner-border spinner-border-sm text-danger"
                                role="status"
                            />

                            <div className="small text-muted mt-2">
                                Memuat data unit...
                            </div>

                        </div>

                    ) : (

                        <div className="table-responsive border ui-radius-panel">

                            <table
                                className="table table-hover align-middle small mb-0"
                                style={{
                                    minWidth: 520,
                                }}
                            >

                                <thead className="table-light">

                                    <tr>
                                        <th
                                            scope="col"
                                            className="ps-3 py-3"
                                            style={{ width: 70 }}
                                        >
                                            No.
                                        </th>

                                        <th scope="col">
                                            Nama Unit / Program Studi
                                        </th>

                                        <th
                                            scope="col"
                                            style={{ width: 120 }}
                                        >
                                            Status
                                        </th>

                                        <th
                                            scope="col"
                                            className="text-end pe-3"
                                            style={{ width: 130 }}
                                        >
                                            Aksi
                                        </th>
                                    </tr>

                                </thead>

                                <tbody>

                                    {filteredUnits.map(
                                        (unit, index) => (

                                            <tr key={unit.id}>

                                                <td className="ps-3 py-3">
                                                    {index + 1}
                                                </td>

                                                <td className="fw-semibold">
                                                    {unit.name}
                                                </td>

                                                <td>

                                                    <span
                                                        className={
                                                            unit.is_active
                                                                ? 'text-success'
                                                                : 'text-muted'
                                                        }
                                                    >
                                                        <i
                                                            className="bi bi-circle-fill me-2"
                                                            style={{
                                                                fontSize: 7,
                                                            }}
                                                        />

                                                        {unit.is_active
                                                            ? 'Aktif'
                                                            : 'Nonaktif'}
                                                    </span>

                                                </td>

                                                <td className="pe-3">

                                                    <div className="d-flex justify-content-end gap-2">

                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-secondary"
                                                            onClick={() =>
                                                                openEditForm(unit)
                                                            }
                                                            disabled={
                                                                !canManage ||
                                                                busy ||
                                                                formOpen
                                                            }
                                                            title="Edit unit"
                                                            aria-label={`Edit ${unit.name}`}
                                                        >
                                                            <i className="bi bi-pencil-square" />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className={`btn btn-sm ${
                                                                unit.is_active
                                                                    ? 'btn-outline-danger'
                                                                    : 'btn-outline-success'
                                                            }`}
                                                            onClick={() =>
                                                                handleToggleStatus(unit)
                                                            }
                                                            disabled={
                                                                !canManage ||
                                                                busy ||
                                                                formOpen
                                                            }
                                                            title={
                                                                unit.is_active
                                                                    ? 'Nonaktifkan unit'
                                                                    : 'Aktifkan unit'
                                                            }
                                                            aria-label={
                                                                unit.is_active
                                                                    ? `Nonaktifkan ${unit.name}`
                                                                    : `Aktifkan ${unit.name}`
                                                            }
                                                        >
                                                            {processingId === unit.id ? (

                                                                <span className="spinner-border spinner-border-sm" />

                                                            ) : (

                                                                <i className="bi bi-power" />

                                                            )}
                                                        </button>

                                                    </div>

                                                </td>

                                            </tr>

                                        )
                                    )}

                                    {filteredUnits.length === 0 && (

                                        <tr>

                                            <td
                                                colSpan={4}
                                                className="text-center text-muted py-5"
                                            >
                                                {error
                                                    ? 'Data unit gagal dimuat.'
                                                    : 'Tidak ada unit yang sesuai.'}
                                            </td>

                                        </tr>

                                    )}

                                </tbody>

                            </table>

                        </div>

                    )}

                    {!loading && (

                        <div className="small text-muted mt-3">
                            Menampilkan {filteredUnits.length}
                            {' '}dari {units.length} unit.
                        </div>

                    )}

                </div>

            </section>

        </div>
    );

}
