import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import api from '../../api/axios';

import {
    getStoredUser,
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

export default function UnitManagementPage() {

    const currentUser = getStoredUser();

    const canManage =
        currentUser?.role === 'superadmin';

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

        if (!canManage) {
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

    }, [canManage]);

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

    if (!canManage) {

        return (
            <div className="alert alert-warning">
                Halaman ini hanya dapat diakses
                oleh Superadmin.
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

            {/* FORM TAMBAH / EDIT */}

            {formOpen && (

                <section className="card border shadow-sm rounded-3 mb-3">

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

            <section className="card border shadow-sm rounded-3">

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

                        <div className="table-responsive border rounded-3">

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
