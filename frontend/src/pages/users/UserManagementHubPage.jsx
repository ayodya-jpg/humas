import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import {
    Link,
    useSearchParams,
} from 'react-router-dom';

import api, {
    clearLocalSession,
} from '../../api/axios';

import {
    getStoredUser,
    hasPermission,
} from '../../components/ProtectedRoute';

import UserManagementPage from './UserManagementPage';
import UnitManagementPage from './UnitManagementPage';

import AdminRecoveryRequestsPage from '../security/AdminRecoveryRequestsPage';

/*
|--------------------------------------------------------------------------
| KONSTANTA
|--------------------------------------------------------------------------
*/

const EMPTY_FORM = {
    name: '',
    email: '',
    phone_number: '',
    unit_id: '',
    job_title: '',
    current_password: '',
};

const PROFILE_FIELDS = [
    {
        name: 'name',
        label: 'Nama Lengkap',
        type: 'text',
        required: true,
        maxLength: 255,
    },
    {
        name: 'email',
        label: 'Email',
        type: 'email',
        required: true,
        maxLength: 255,
    },
    {
        name: 'phone_number',
        label: 'Nomor HP / WhatsApp',
        type: 'tel',
        required: false,
        maxLength: 30,
    },
    {
        name: 'unit_id',
        label: 'Unit / Program Studi',
        type: 'select',
        required: true,
    },
    {
        name: 'job_title',
        label: 'Jabatan',
        type: 'text',
        required: false,
        maxLength: 150,
    },
];

const ROLE_LABELS = {
    user: 'User',
    admin: 'Admin',
    admin_humas: 'Admin HUMAS',
    admin_sekpim: 'Admin SEKPiM',
    superadmin: 'Superadmin',
};

const getErrorMessage = (error) => {
    const errors = error?.response?.data?.errors;

    if (errors && typeof errors === 'object') {
        const firstError = Object.values(errors)
            .flat()
            .find((value) => typeof value === 'string');

        if (firstError) {
            return firstError;
        }
    }

    return (
        error?.response?.data?.message ||
        error?.message ||
        'Terjadi kesalahan saat memproses permintaan.'
    );
};

const normalizeForm = (user) => ({
    name: String(user?.name ?? ''),
    email: String(user?.email ?? ''),
    phone_number: String(user?.phone_number ?? ''),
    unit_id: String(user?.unit_id ?? ''),
    job_title: String(user?.job_title ?? ''),
    current_password: '',
});

/*
|--------------------------------------------------------------------------
| EDIT PROFIL USER
|--------------------------------------------------------------------------
|
| Hanya Superadmin yang dapat menggunakan fitur ini.
|
| Keamanan utama dilakukan oleh Laravel:
| - Auth Sanctum
| - Verifikasi role Superadmin
| - Validasi field
| - Konfirmasi password Superadmin
| - Audit log
|
*/

function UserProfileEditor() {
    const currentUser = getStoredUser();

    const canManageProfiles = hasPermission(
        currentUser,
        'users.profiles.manage'
    );

    const isSuperadminActor =
        currentUser?.role === 'superadmin';

    const [users, setUsers] = useState([]);
    const [masterUnits, setMasterUnits] = useState([]);
    const [selectedId, setSelectedId] = useState('');

    const [search, setSearch] = useState('');

    const [unitFilter, setUnitFilter] =
        useState('all');

    const unitOptions = useMemo(
        () => [...new Set([
            ...masterUnits.map(
                (unit) =>
                    String(unit.name || '')
                        .trim()
                        .toUpperCase()
            ),

            ...users.map(
                (user) =>
                    String(user.unit_name || '')
                        .trim()
                        .toUpperCase()
            ),
        ].filter(Boolean))]
            .sort((a, b) =>
                a.localeCompare(b, 'id')
            ),
        [masterUnits, users]
    );

    const [form, setForm] = useState(EMPTY_FORM);
    const [originalForm, setOriginalForm] = useState(
        EMPTY_FORM
    );

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    /*
    |--------------------------------------------------------------------------
    | LOAD USERS
    |--------------------------------------------------------------------------
    */

    const loadUsers = useCallback(async () => {
        setLoading(true);
        setError('');

        try {
            const [response, unitResponse] =
                await Promise.all([
                    api.get('/admin/user-profiles'),
                    api.get(
                        hasPermission(currentUser, 'units.view')
                            ? '/admin/organizational-units'
                            : '/organizational-units'
                    ),
                ]);

            const unitRecords = unitResponse?.data?.data;

            if (!Array.isArray(unitRecords)) {
                throw new Error(
                    'Master unit gagal dimuat.'
                );
            }

            const records = response?.data?.data;

            const unitsMap = new Map(
                unitRecords.map(
                    unit => [String(unit.id), unit]
                )
            );

            if (Array.isArray(records)) {
                records.forEach(user => {
                    if (
                        user.unit_id &&
                        !unitsMap.has(String(user.unit_id))
                    ) {
                        unitsMap.set(
                            String(user.unit_id),
                            {
                                id: user.unit_id,
                                name: user.unit_name || '-',
                                is_active: false,
                            }
                        );
                    }
                });
            }

            setMasterUnits(
                Array.from(unitsMap.values())
            );

            setUsers(
                Array.isArray(records)
                    ? records
                    : []
            );
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadUsers();
    }, [loadUsers]);

    /*
    |--------------------------------------------------------------------------
    | SELECTED USER
    |--------------------------------------------------------------------------
    */

    const selectedUser = useMemo(
        () =>
            users.find(
                (user) =>
                    String(user.id) ===
                    String(selectedId)
            ) || null,
        [users, selectedId]
    );

    /*
    |--------------------------------------------------------------------------
    | FILTER USERS
    |--------------------------------------------------------------------------
    */

    const filteredUsers = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        return users.filter((user) => {
            const unit = String(user.unit_name || '')
                .trim()
                .toUpperCase();

            const matchesUnit =
                unitFilter === 'all' ||
                (unitFilter === '__empty__' && !unit) ||
                unit === unitFilter;

            const searchableText = [
                user.name,
                user.username,
                user.email,
                user.role,
                user.unit_name,
                user.job_title,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            return matchesUnit &&
                searchableText.includes(keyword);
        });
    }, [users, search, unitFilter]);

    /*
    |--------------------------------------------------------------------------
    | PILIH AKUN
    |--------------------------------------------------------------------------
    */

    const handleSelectUser = (event) => {
        const id = event.target.value;

        if (saving || String(id) === String(selectedId)) {
            return;
        }

        if (
            hasChanges &&
            !window.confirm(
                'Perubahan belum disimpan. Pindah ke pengguna lain?'
            )
        ) {
            return;
        }

        setSelectedId(id);

        const user = users.find(
            (item) =>
                String(item.id) === String(id)
        );

        const nextForm = user
            ? normalizeForm(user)
            : { ...EMPTY_FORM };

        setForm(nextForm);
        setOriginalForm(nextForm);

        setError('');
        setSuccess('');
    };

    /*
    |--------------------------------------------------------------------------
    | HANDLE INPUT
    |--------------------------------------------------------------------------
    */

    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));

        setError('');
        setSuccess('');
    };

    /*
    |--------------------------------------------------------------------------
    | DETEKSI PERUBAHAN
    |--------------------------------------------------------------------------
    */

    const hasChanges = PROFILE_FIELDS.some(
        (field) =>
            String(form[field.name] ?? '').trim() !==
            String(originalForm[field.name] ?? '').trim()
    );

    const emailChanged =
        form.email.trim().toLowerCase() !==
        originalForm.email.trim().toLowerCase();

    /*
    |--------------------------------------------------------------------------
    | BATALKAN PERUBAHAN
    |--------------------------------------------------------------------------
    */

    const resetForm = () => {
        setForm({
            ...originalForm,
            current_password: '',
        });

        setError('');
        setSuccess('');
    };

    /*
    |--------------------------------------------------------------------------
    | SIMPAN PROFIL USER
    |--------------------------------------------------------------------------
    */

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (!canManageProfiles) {
            setError(
                'Anda hanya memiliki izin melihat profil.'
            );
            return;
        }

        if (
            !selectedUser ||
            !hasChanges ||
            saving
        ) {
            return;
        }

        setError('');
        setSuccess('');

        if (!form.current_password) {
            setError(
                'Masukkan password akun Anda untuk mengonfirmasi perubahan.'
            );
            return;
        }

        setSaving(true);

        try {
            const payload = {
                name: form.name.trim(),
                email: form.email.trim(),

                phone_number:
                    form.phone_number.trim(),

                unit_id: Number(form.unit_id),

                job_title:
                    form.job_title.trim(),

                current_password:
                    form.current_password,
            };

            const response = await api.put(
                `/admin/user-profiles/${selectedUser.id}`,
                payload
            );

            const result = response?.data;

            if (result?.success !== true) {
                throw new Error(
                    result?.message ||
                    'Profil user gagal diperbarui.'
                );
            }

            const updatedUser = result.data;

            /*
             * Sinkronisasi daftar user
             * setelah perubahan berhasil.
             */

            setUsers((previous) =>
                previous.map((user) =>
                    Number(user.id) ===
                    Number(updatedUser.id)
                        ? {
                            ...user,
                            ...updatedUser,
                        }
                        : user
                )
            );

            const updatedForm = normalizeForm(
                updatedUser
            );

            setForm(updatedForm);
            setOriginalForm(updatedForm);

            /*
             * Jika Superadmin mengubah
             * profil akunnya sendiri,
             * sinkronkan data tampilan.
             */

            const isOwnAccount =
                Number(currentUser?.id) ===
                Number(updatedUser.id);

            if (isOwnAccount) {
                try {
                    const raw = localStorage.getItem(
                        'admin_user'
                    );

                    const storedUser = raw
                        ? JSON.parse(raw)
                        : {};

                    localStorage.setItem(
                        'admin_user',
                        JSON.stringify({
                            ...storedUser,
                            name: updatedUser.name,
                            email: updatedUser.email,
                        })
                    );
                } catch {
                    // Data tampilan akan diperbarui
                    // saat login berikutnya.
                }
            }

            /*
             * Jika email Superadmin sendiri
             * berubah, backend mencabut token.
             */

            if (
                isOwnAccount &&
                result.session_revoked === true
            ) {
                clearLocalSession();

                window.location.replace('/login');
                return;
            }

            setSuccess(
                emailChanged
                    ? 'Profil diperbarui. Akun yang emailnya berubah harus login ulang.'
                    : 'Profil pengguna berhasil diperbarui.'
            );

            /*
             * Hindari menyimpan password
             * pada state setelah request.
             */

        } catch (err) {
            setError(getErrorMessage(err));

            setForm((previous) => ({
                ...previous,
                current_password: '',
            }));
        } finally {
            setSaving(false);
        }
    };

    /*
    |--------------------------------------------------------------------------
    | RENDER
    |--------------------------------------------------------------------------
    */

    return (
        <section className="card border-0 shadow-sm ui-radius-card">
            <div className="card-body p-4 p-lg-5">

                {/* HEADER */}

                <div className="d-flex align-items-start justify-content-between flex-wrap gap-3 mb-4">
                    <div>
                        <h2 className="h5 fw-bold mb-2">
                            Edit Profil Pengguna
                        </h2>

                        <p className="text-muted mb-0">
                            Kelola informasi identitas dan kontak akun pengguna.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm"
                        onClick={loadUsers}
                        disabled={loading || saving}
                    >
                        <i className="bi bi-arrow-clockwise me-2" />
                        Muat Ulang
                    </button>
                </div>

                {/* ERROR */}

                {error && (
                    <div
                        className="alert alert-danger"
                        role="alert"
                    >
                        {error}
                    </div>
                )}

                {/* SUCCESS */}

                {success && (
                    <div
                        className="alert alert-success"
                        role="status"
                    >
                        {success}
                    </div>
                )}

                {/* LOADING */}

                {loading ? (
                    <div className="text-center py-5">
                        <div
                            className="spinner-border text-danger"
                            role="status"
                        />

                        <p className="text-muted mt-3 mb-0">
                            Memuat data pengguna...
                        </p>
                    </div>
                ) : (
                    <>
                                                {/* FILTER PENGGUNA */}

                        <div className="row g-3 mb-3">
                            <div className="col-md-7">
                                <label
                                    htmlFor="user-profile-search"
                                    className="form-label"
                                >
                                    Cari User
                                </label>

                                <div className="input-group">
                                    <span className="input-group-text bg-white">
                                        <i className="bi bi-search" />
                                    </span>

                                    <input
                                        id="user-profile-search"
                                        type="search"
                                        className="form-control"
                                        placeholder="Nama, username, atau email"
                                        value={search}
                                        onChange={(event) =>
                                            setSearch(event.target.value)
                                        }
                                    />
                                </div>
                            </div>

                            <div className="col-md-5">
                                <label
                                    htmlFor="user-profile-unit"
                                    className="form-label"
                                >
                                    Filter Unit / Program Studi
                                </label>

                                <select
                                    id="user-profile-unit"
                                    className="form-select"
                                    value={unitFilter}
                                    onChange={(event) =>
                                        setUnitFilter(event.target.value)
                                    }
                                >
                                    <option value="all">
                                        Semua Unit
                                    </option>

                                    {unitOptions.map((unit) => (
                                        <option
                                            key={unit}
                                            value={unit}
                                        >
                                            {unit}
                                        </option>
                                    ))}

                                    <option value="__empty__">
                                        Belum Mengisi Unit
                                    </option>
                                </select>
                            </div>
                        </div>

                        <div
                            className="table-responsive border ui-radius-panel mb-2"
                            style={{
                                maxHeight: 350,
                                overflowY: 'auto',
                            }}
                        >
                            <table className="table table-hover align-middle mb-0 small">
                                <thead
                                    className="table-light"
                                    style={{
                                        position: 'sticky',
                                        top: 0,
                                        zIndex: 1,
                                    }}
                                >
                                    <tr>
                                        <th scope="col">Nama User</th>
                                        <th scope="col">Unit</th>
                                        <th scope="col">Role</th>
                                        <th scope="col" className="text-end">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {filteredUsers.map((user) => (
                                        <tr
                                            key={user.id}
                                            className={
                                                String(user.id) === String(selectedId)
                                                    ? 'table-active'
                                                    : ''
                                            }
                                        >
                                            <td>
                                                <div className="fw-semibold">
                                                    {user.name}
                                                </div>

                                                <div className="text-muted">
                                                    @{user.username}
                                                </div>
                                            </td>

                                            <td>
                                                {user.unit_name || '-'}
                                            </td>

                                            <td>
                                                {ROLE_LABELS[user.role] || user.role}
                                            </td>

                                            <td className="text-end">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-secondary"
                                                    disabled={saving}
                                                    onClick={() =>
                                                        handleSelectUser({
                                                            target: {
                                                                value: String(user.id),
                                                            },
                                                        })
                                                    }
                                                >
                                                    <i className="bi bi-pencil-square me-1" />
                                                    Edit
                                                </button>
                                            </td>
                                        </tr>
                                    ))}

                                    {filteredUsers.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="text-center text-muted py-4"
                                            >
                                                Tidak ada pengguna yang sesuai.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div className="small text-muted mb-4">
                            Menampilkan {filteredUsers.length} dari {users.length} pengguna.
                        </div>

                        {selectedUser && (
                            <div className="border-top pt-4 mb-3">
                                <h2 className="h6 fw-semibold mb-1">
                                    Form Edit Profil
                                </h2>

                                <div className="small text-muted">
                                    Akun yang sedang diedit: {selectedUser.name}
                                </div>
                            </div>
                        )}

                        {/* EDIT FORM */}

                        {selectedUser && (
                            <form onSubmit={handleSubmit}>

                                <fieldset disabled={!canManageProfiles || saving}>

                                {/* ACCOUNT INFO */}

                                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-4">
                                    <div>
                                        <h3 className="h6 fw-bold mb-1">
                                            {selectedUser.name}
                                        </h3>

                                        <div className="small text-muted">
                                            @{selectedUser.username}
                                            {' · '}
                                            {ROLE_LABELS[selectedUser.role] ||
                                                selectedUser.role}
                                        </div>
                                    </div>

                                    {isSuperadminActor && (
    <Link
        to={`/admin/users/${selectedUser.id}/edit`}
        className="btn btn-outline-secondary btn-sm"
    >
        <i className="bi bi-gear me-2" />
        Username, Password &amp; Hak Akses
    </Link>
)}
                                </div>

                                <div className="row g-3">
                                    {PROFILE_FIELDS.map((field) => (
                                        <div
                                            key={field.name}
                                            className="col-md-6"
                                        >
                                            <label
                                                htmlFor={`user-profile-${field.name}`}
                                                className="form-label fw-semibold"
                                            >
                                                {field.label}

                                                {field.required && (
                                                    <span className="text-danger ms-1">
                                                        *
                                                    </span>
                                                )}
                                            </label>

                                            {field.name === 'unit_id' ? (

                                                <select
                                                    id={`user-profile-${field.name}`}
                                                    name="unit_id"
                                                    className="form-select"
                                                    value={form.unit_id}
                                                    onChange={handleChange}
                                                    disabled={
                                                        saving ||
                                                        (
                                                            !isSuperadminActor &&
                                                            Number(selectedUser?.id) ===
                                                            Number(currentUser?.id)
                                                        )
                                                    }
                                                    required
                                                >
                                                    <option value="">
                                                        Pilih Unit / Program Studi
                                                    </option>

                                                    {masterUnits
                                                        .filter((unit) =>
                                                            unit.is_active ||
                                                            String(unit.id) ===
                                                            String(originalForm.unit_id)
                                                        )
                                                        .map((unit) => (
                                                            <option
                                                                key={unit.id}
                                                                value={String(unit.id)}
                                                            >
                                                                {unit.name}
                                                                {!unit.is_active
                                                                    ? ' (Nonaktif)'
                                                                    : ''}
                                                            </option>
                                                        ))
                                                    }
                                                </select>

                                            ) : (
                                            <input
                                                id={`user-profile-${field.name}`}
                                                name={field.name}
                                                type={field.type}
                                                className="form-control"
                                                required={
                                                    field.required
                                                }
                                                maxLength={
                                                    field.maxLength
                                                }
                                                minLength={
                                                    field.name === 'name'
                                                        ? 3
                                                        : undefined
                                                }
                                                value={
                                                    form[field.name]
                                                }
                                                onChange={handleChange}
                                            />
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {/* PASSWORD CONFIRMATION */}

                                <div className="border ui-radius-panel p-3 mt-4 bg-light">
                                    <h4 className="h6 fw-bold mb-2">
                                        Konfirmasi Perubahan
                                    </h4>

                                    <p className="small text-muted mb-3">
                                        Untuk melindungi data pengguna,
                                        setiap perubahan profil harus
                                        dikonfirmasi menggunakan password
                                        akun yang sedang login.
                                    </p>

                                    {emailChanged && (
                                        <div className="alert alert-warning small">
                                            Email pengguna akan berubah.
                                            Sesi login akun terkait akan
                                            diakhiri oleh sistem.
                                        </div>
                                    )}

                                    <label
                                        htmlFor="admin-profile-password"
                                        className="form-label fw-semibold"
                                    >
                                        Password Akun Anda
                                    </label>

                                    <input
                                        id="admin-profile-password"
                                        name="current_password"
                                        type="password"
                                        className="form-control"
                                        autoComplete="current-password"
                                        required={hasChanges}
                                        value={
                                            form.current_password
                                        }
                                        onChange={handleChange}
                                        placeholder="Masukkan password akun Anda"
                                    />
                                </div>

                                {/* ACTION BUTTONS */}

                                <div className="d-flex justify-content-end flex-wrap gap-2 mt-4">
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary px-4"
                                        onClick={resetForm}
                                        disabled={
                                            saving ||
                                            !hasChanges
                                        }
                                    >
                                        Batal
                                    </button>

                                    <button
                                        type="submit"
                                        className="btn btn-danger px-4"
                                        disabled={
                                            saving ||
                                            !hasChanges
                                        }
                                    >
                                        {saving
                                            ? 'Menyimpan...'
                                            : 'Simpan Perubahan'}
                                    </button>
                                </div>
                                </fieldset>

                            </form>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}

/*
|--------------------------------------------------------------------------
| MANAJEMEN USER TERPADU
|--------------------------------------------------------------------------
*/

export default function UserManagementHubPage() {

    const [searchParams] = useSearchParams();

    const currentUser = getStoredUser();

    const canViewUsers = hasPermission(
        currentUser,
        'users.view'
    );

    const canViewProfiles = hasPermission(
        currentUser,
        'users.profiles.view'
    );

    const canViewUnits = hasPermission(
        currentUser,
        'units.view'
    );

    const canViewRecovery = hasPermission(
        currentUser,
        'users.recovery.view'
    );

    const availableTabs = [];

    if (canViewUsers) {
        availableTabs.push('users');
    }

    if (canViewProfiles) {
        availableTabs.push('profiles');
    }

    if (canViewUnits) {
        availableTabs.push('units');
    }

    if (canViewRecovery) {
        availableTabs.push('recovery');
    }

    const requestedTab =
        searchParams.get('tab');

    if (
        requestedTab &&
        !availableTabs.includes(requestedTab)
    ) {
        return (
            <div className="alert alert-warning">
                Anda tidak memiliki izin mengakses fitur ini.
            </div>
        );
    }

    const activeTab =
        requestedTab ||
        availableTabs[0];

    return (
        <div className="container-fluid px-0">

            {activeTab === 'users' &&
                canViewUsers && (
                    <UserManagementPage />
                )}

            {activeTab === 'profiles' &&
                canViewProfiles && (
                    <UserProfileEditor />
                )}

            {activeTab === 'units' &&
                canViewUnits && (
                    <UnitManagementPage />
                )}

            {activeTab === 'recovery' &&
                canViewRecovery && (
                    <AdminRecoveryRequestsPage />
                )}

            {!activeTab && (
                <div className="alert alert-warning">
                    Anda tidak memiliki izin mengakses fitur ini.
                </div>
            )}

        </div>
    );
}