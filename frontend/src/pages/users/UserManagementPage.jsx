import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import { Link } from 'react-router-dom';

import api from '../../api/axios';

import {
    closeAlert,
    showConfirmAlert,
    showErrorAlert,
    showLoadingAlert,
    showSuccessAlert,
} from '../../utils/sweetAlert';

const ROLE_OPTIONS = [
    {
        value: 'superadmin',
        label: 'Super Admin',
        icon: 'bi-shield-lock-fill',
        color: 'danger',
    },
    {
        value: 'admin',
        label: 'Admin',
        icon: 'bi-person-badge-fill',
        color: 'primary',
    },
    {
        value: 'admin_humas',
        label: 'Admin Humas',
        icon: 'bi-megaphone-fill',
        color: 'danger',
    },
    {
        value: 'admin_sekpim',
        label: 'Admin SEKPiM',
        icon: 'bi-briefcase-fill',
        color: 'success',
    },
    {
        value: 'user',
        label: 'User',
        icon: 'bi-person-fill',
        color: 'secondary',
    },
];

const PERMISSION_LABELS = {
    'schedule.content.view': { label: 'Lihat Calendar of Content', icon: 'bi-calendar3' },
    'schedule.content.manage': { label: 'Kelola Calendar of Content', icon: 'bi-calendar3' },
    'schedule.content.export': { label: 'Export Calendar of Content', icon: 'bi-calendar3' },
    'schedule.export': { label: 'Export Agenda Kalender', icon: 'bi-calendar3' },

    'schedule.details.view': {
        label: 'Lihat Detail Jadwal Internal',
        icon: 'bi-calendar-event',
    },

    'schedule.manage': {
        label: 'Kelola Kalender Jadwal',
        icon: 'bi-calendar-plus',
    },

    'schedule.integrated.view': {
        label: 'Lihat Kalender Terintegrasi',
        icon: 'bi-calendar-week',
    },

    'users.create': {
        label: 'Tambah User',
        icon: 'bi-person-plus',
    },

    'users.update': {
        label: 'Edit User',
        icon: 'bi-person-gear',
    },

    'users.delete': {
        label: 'Hapus User',
        icon: 'bi-person-dash',
    },

    'users.permissions.manage': {
        label: 'Kelola Hak Akses',
        icon: 'bi-shield-lock',
    },


    'users.profiles.view': {
        label: 'Lihat Profil User',
        icon: 'bi-person-vcard',
    },

    'users.profiles.manage': {
        label: 'Kelola Profil User',
        icon: 'bi-person-gear',
    },

    'users.recovery.view': {
        label: 'Lihat Pengajuan Pemulihan',
        icon: 'bi-shield',
    },

    'users.recovery.process': {
        label: 'Proses Pemulihan Akun',
        icon: 'bi-shield-check',
    },


    'settings.services.view': {
        label: 'Lihat Pengaturan Layanan',
        icon: 'bi-gear',
    },

    'settings.services.manage': {
        label: 'Kelola Ketersediaan Layanan',
        icon: 'bi-gear-fill',
    },

    'settings.rules.manage': {
        label: 'Kelola Ketentuan Pengajuan',
        icon: 'bi-calendar-check',
    },

    'settings.contacts.view': {
        label: 'Lihat Kontak & PIC',
        icon: 'bi-person-lines-fill',
    },

    'settings.contacts.manage': {
        label: 'Kelola Kontak & PIC',
        icon: 'bi-pencil-square',
    },

    'units.view': {
        label: 'Lihat Data Unit',
        icon: 'bi-building',
    },

    'units.manage': {
        label: 'Kelola Data Unit',
        icon: 'bi-building-gear',
    },


    'approval.directorate.view': {
        label: 'Lihat Approval Jadwal',
        icon: 'bi-calendar2-check-fill',
    },

    'approval.directorate.process': {
        label: 'Proses Approval Jadwal',
        icon: 'bi-calendar-check-fill',
    },

    'schedule.activity.view': {
        label: 'Lihat Riwayat Jadwal',
        icon: 'bi-clock-history',
    },


    'monitoring.actions.view': {
        label: 'Lihat Riwayat Aktivitas',
        icon: 'bi-clock-history',
    },

    'monitoring.devices.view': {
        label: 'Lihat Seluruh Perangkat',
        icon: 'bi-pc-display',
    },

    'monitoring.devices.revoke': {
        label: 'Logout Paksa Perangkat',
        icon: 'bi-box-arrow-right',
    },

    'dashboard.view': {
        label: 'Dashboard',
        icon: 'bi-speedometer2',
    },
    'dashboard.sla.view': {
        label: 'Lihat Laporan SLA',
        icon: 'bi-clock-history',
    },

    'sla.settings.manage': {
        label: 'Kelola Target SLA',
        icon: 'bi-sliders',
    },
    'dashboard.sla.export': {
        label: 'Export Excel SLA',
        icon: 'bi-file-earmark-excel',
    },

    'request.merchandise.create': {
        label: 'Ajukan Merchandise',
        icon: 'bi-gift-fill',
    },

    'request.humas.create': {
        label: 'Request Liputan',
        icon: 'bi-camera-reels-fill',
    },

    'request.borrowing.create': {
        label: 'Ajukan Peminjaman & Request Kop, Amplop & Map',
        icon: 'bi-box-seam-fill',
    },

    'request.history.view': {
        label: 'Riwayat Pengajuan',
        icon: 'bi-clock-history',
    },

    'approval.merchandise.view': {
        label: 'Lihat Approval Merchandise',
        icon: 'bi-eye-fill',
    },

    'approval.merchandise.process': {
        label: 'Proses Merchandise',
        icon: 'bi-check-circle-fill',
    },

    'approval.humas.view': {
        label: 'Lihat Approval Liputan',
        icon: 'bi-eye-fill',
    },

    'approval.humas.process': {
        label: 'Proses Liputan Humas',
        icon: 'bi-check-circle-fill',
    },

    'approval.borrowing.view': {
        label: 'Lihat Approval Peminjaman & Request Kop, Amplop & Map',
        icon: 'bi-eye-fill',
    },

    'approval.borrowing.process': {
        label: 'Proses Peminjaman & Request Kop, Amplop & Map',
        icon: 'bi-check-circle-fill',
    },

    'categories.view': {
        label: 'Lihat Kategori',
        icon: 'bi-tags-fill',
    },

    'categories.manage': {
        label: 'Kelola Kategori',
        icon: 'bi-pencil-square',
    },

    'products.view': {
        label: 'Lihat Produk',
        icon: 'bi-boxes',
    },

    'products.manage': {
        label: 'Kelola Produk',
        icon: 'bi-pencil-square',
    },

    'users.view': {
        label: 'Lihat Data User',
        icon: 'bi-people-fill',
    },

    'users.manage': {
        label: 'Akses Manajemen User (Lama)',
        icon: 'bi-person-gear',
    },
};

const PERMISSION_GROUPS = [
    {
        label: 'Kalender Jadwal',

        icon: 'bi-calendar3',

        permissions: [
            'schedule.content.view',
            'schedule.content.manage',
            'schedule.content.export',
            'schedule.export',
            'schedule.details.view',
            'schedule.manage',
            'schedule.integrated.view',
        ],
    },

    {
        label: 'Delegasi Manajemen User',
        icon: 'bi-person-gear',
        permissions: [
            'users.create',
            'users.update',
            'users.delete',
            'users.permissions.manage',
        ],
    },


    {
        label: 'Edit Profil User',
        icon: 'bi-person-vcard',
        permissions: [
            'users.profiles.view',
            'users.profiles.manage',
        ],
    },

    {
        label: 'Persetujuan Pemulihan',
        icon: 'bi-shield-check',
        permissions: [
            'users.recovery.view',
            'users.recovery.process',
        ],
    },


    {
        label: 'Pengaturan Layanan',
        icon: 'bi-gear-fill',
        permissions: [
            'settings.services.view',
            'settings.services.manage',
            'settings.rules.manage',
        ],
    },

    {
        label: 'Kontak & PIC Layanan',
        icon: 'bi-person-lines-fill',
        permissions: [
            'settings.contacts.view',
            'settings.contacts.manage',
        ],
    },

    {
        label: 'Manajemen Unit',
        icon: 'bi-building',
        permissions: [
            'units.view',
            'units.manage',
        ],
    },


    {
        label: 'Approval Jadwal Direktorat',
        icon: 'bi-calendar2-check-fill',
        permissions: [
            'approval.directorate.view',
            'approval.directorate.process',
        ],
    },

    {
        label: 'Riwayat Jadwal',
        icon: 'bi-clock-history',
        permissions: [
            'schedule.activity.view',
        ],
    },


    {
        label: 'Riwayat Aktivitas',

        icon: 'bi-clock-history',

        permissions: [
            'monitoring.actions.view',
        ],
    },

    {
        label: 'Monitoring Perangkat',
        icon: 'bi-pc-display',
        permissions: [
            'monitoring.devices.view',
            'monitoring.devices.revoke',
        ],
    },

    {
        label: 'Umum',
        icon: 'bi-grid-fill',
        permissions: [
            'dashboard.view',
            'dashboard.sla.view',
            'dashboard.sla.export',
            'sla.settings.manage',
        ],
    },
    {
        label: 'Pengajuan',
        icon: 'bi-send-fill',
        permissions: [
            'request.merchandise.create',
            'request.humas.create',
            'request.borrowing.create',
            'request.history.view',
        ],
    },
    {
        label: 'Approval Merchandise',
        icon: 'bi-gift-fill',
        permissions: [
            'approval.merchandise.view',
            'approval.merchandise.process',
        ],
    },
    {
        label: 'Approval Humas',
        icon: 'bi-camera-reels-fill',
        permissions: [
            'approval.humas.view',
            'approval.humas.process',
        ],
    },
    {
        label: 'Approval Peminjaman & Request Kop, Amplop & Map',
        icon: 'bi-box-seam-fill',
        permissions: [
            'approval.borrowing.view',
            'approval.borrowing.process',
        ],
    },
    {
        label: 'Master Data',
        icon: 'bi-database-fill',
        permissions: [
            'categories.view',
            'categories.manage',
            'products.view',
            'products.manage',
        ],
    },
    {
        label: 'Manajemen User',
        icon: 'bi-people-fill',
        permissions: [
            'users.view',
            'users.manage',
        ],
    },
];

const getCurrentUser = () => {
    try {
        return JSON.parse(
            localStorage.getItem('admin_user') || '{}'
        );
    } catch {
        return {};
    }
};

const normalizePermissions = (permissions) => {
    if (!Array.isArray(permissions)) {
        return [];
    }

    return [
        ...new Set(
            permissions.filter(
                (permission) =>
                    typeof permission === 'string' &&
                    permission.trim() !== ''
            )
        ),
    ];
};

const hasPermission = (
    currentUser,
    permission
) => {
    if (
        currentUser?.role ===
        'superadmin'
    ) {
        return true;
    }

    return normalizePermissions(
        currentUser?.permissions
    ).includes(permission);
};

const getRoleConfig = (role) => {
    return (
        ROLE_OPTIONS.find(
            (option) =>
                option.value === role
        ) || {
            value: role,
            label:
                role ||
                'Tidak diketahui',
            icon: 'bi-person-fill',
            color: 'secondary',
        }
    );
};

const getBackendErrorMessage = (
    error,
    fallbackMessage = 'Proses gagal dilakukan.'
) => {
    const responseData =
        error?.response?.data;

    if (responseData?.errors) {
        const firstError =
            Object.values(
                responseData.errors
            )?.[0]?.[0];

        if (firstError) {
            return firstError;
        }
    }

    if (responseData?.message) {
        return responseData.message;
    }

    return fallbackMessage;
};

const formatDateTime = (date) => {
    if (!date) {
        return '-';
    }

    const parsedDate =
        new Date(date);

    if (
        Number.isNaN(
            parsedDate.getTime()
        )
    ) {
        return '-';
    }

    return parsedDate.toLocaleString(
        'id-ID',
        {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }
    );
};

const extractArray = (response) => {
    const payload =
        response?.data?.data;

    if (Array.isArray(payload)) {
        return payload;
    }

    if (
        payload &&
        Array.isArray(payload.data)
    ) {
        return payload.data;
    }

    return [];
};

const getPermissionGroupSummary = (
    userPermissions
) => {
    const normalizedPermissions =
        normalizePermissions(
            userPermissions
        );

    return PERMISSION_GROUPS
        .map((group) => {
            const selectedPermissions =
                group.permissions.filter(
                    (permission) =>
                        normalizedPermissions.includes(
                            permission
                        )
                );

            return {
                ...group,
                selectedPermissions,
                count:
                    selectedPermissions.length,
            };
        })
        .filter(
            (group) =>
                group.count > 0
        );
};

export default function UserManagementPage() {
    const currentUser =
        useMemo(
            () => getCurrentUser(),
            []
        );

    /*
     * Backend menetapkan create, update, delete,
     * dan pengaturan permission hanya untuk superadmin.
     */
    const canCreate = hasPermission(
        currentUser,
        'users.create'
    );

    const canUpdate = hasPermission(
        currentUser,
        'users.update'
    );

    const canDelete = hasPermission(
        currentUser,
        'users.delete'
    );

    const canManagePermissions = hasPermission(
        currentUser,
        'users.permissions.manage'
    );

    const canManage =
        canCreate ||
        canUpdate ||
        canDelete ||
        canManagePermissions;

    const canView =
        canManage ||
        hasPermission(
            currentUser,
            'users.view'
        );

    const [
        users,
        setUsers,
    ] = useState([]);

    const [
        search,
        setSearch,
    ] = useState('');

    const [
        selectedRole,
        setSelectedRole,
    ] = useState('all');

    const [
        loading,
        setLoading,
    ] = useState(true);

    const [
        refreshing,
        setRefreshing,
    ] = useState(false);

    const [
        deletingId,
        setDeletingId,
    ] = useState(null);

    const [
        expandedUsers,
        setExpandedUsers,
    ] = useState([]);

    const fetchUsers =
        useCallback(
            async (
                isRefresh = false
            ) => {
                if (!canView) {
                    setLoading(false);
                    setUsers([]);

                    return;
                }

                try {
                    if (isRefresh) {
                        setRefreshing(true);
                    } else {
                        setLoading(true);
                    }

                    const response =
                        await api.get(
                            '/admin/users'
                        );

                    setUsers(
                        extractArray(
                            response
                        )
                    );
                } catch (error) {
                    console.error(
                        'Fetch users error:',
                        error?.response?.data ||
                            error
                    );

                    await showErrorAlert(
                        'Gagal Memuat Data',
                        getBackendErrorMessage(
                            error,
                            'Data user gagal dimuat dari server.'
                        )
                    );

                    setUsers([]);
                } finally {
                    setLoading(false);
                    setRefreshing(false);
                }
            },
            [canView]
        );

    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]);

    const filteredUsers =
        useMemo(() => {
            const searchValue =
                search
                    .trim()
                    .toLowerCase();

            return users.filter(
                (user) => {
                    const roleConfig =
                        getRoleConfig(
                            user.role
                        );

                    const effectivePermissions =
                        normalizePermissions(
                            user.permissions
                        );

                    const permissionText =
                        effectivePermissions
                            .map(
                                (permission) =>
                                    PERMISSION_LABELS[
                                        permission
                                    ]?.label ||
                                    permission
                            )
                            .join(' ')
                            .toLowerCase();

                    const matchSearch =
                        !searchValue ||
                        user.name
                            ?.toLowerCase()
                            .includes(
                                searchValue
                            ) ||
                        user.username
                            ?.toLowerCase()
                            .includes(
                                searchValue
                            ) ||
                        user.email
                            ?.toLowerCase()
                            .includes(
                                searchValue
                            ) ||
                        user.role
                            ?.toLowerCase()
                            .includes(
                                searchValue
                            ) ||
                        roleConfig.label
                            .toLowerCase()
                            .includes(
                                searchValue
                            ) ||
                        permissionText.includes(
                            searchValue
                        );

                    const matchRole =
                        selectedRole ===
                            'all' ||
                        user.role ===
                            selectedRole;

                    return (
                        matchSearch &&
                        matchRole
                    );
                }
            );
        }, [
            users,
            search,
            selectedRole,
        ]);

    const summary =
        useMemo(() => {
            return {
                total:
                    users.length,

                superadmin:
                    users.filter(
                        (user) =>
                            user.role ===
                            'superadmin'
                    ).length,

                admin:
                    users.filter(
                        (user) =>
                            user.role ===
                            'admin'
                    ).length,

                admin_humas:
                    users.filter(
                        (user) =>
                            user.role ===
                            'admin_humas'
                    ).length,

                admin_sekpim:
                    users.filter(
                        (user) =>
                            user.role ===
                            'admin_sekpim'
                    ).length,

                user:
                    users.filter(
                        (user) =>
                            user.role ===
                            'user'
                    ).length,
            };
        }, [users]);

    const toggleExpandedUser = (
        userId
    ) => {
        setExpandedUsers(
            (previousUsers) => {
                if (
                    previousUsers.includes(
                        userId
                    )
                ) {
                    return previousUsers.filter(
                        (id) =>
                            id !== userId
                    );
                }

                return [
                    ...previousUsers,
                    userId,
                ];
            }
        );
    };

    const ensureManageAccess = async () => {
        if (canDelete) {
            return true;
        }

        await showErrorAlert(
            'Akses Ditolak',
            'Anda tidak memiliki izin menghapus akun.'
        );

        return false;
    };

    const handleDelete = async (
        user
    ) => {
        if (
            user.can_delete !== true ||
            !(await ensureManageAccess())
        ) {
            return;
        }

        if (
            Number(currentUser.id) ===
            Number(user.id)
        ) {
            await showErrorAlert(
                'Tidak Bisa Dihapus',
                'Akun yang sedang digunakan tidak dapat dihapus.'
            );

            return;
        }

        const confirmation =
            await showConfirmAlert({
                title:
                    'Hapus User?',

                text:
                    `Akun "${user.name}" akan dihapus dari sistem.`,

                confirmButtonText:
                    'Ya, hapus',

                icon:
                    'warning',

                confirmButtonColor:
                    '#dc2626',
            });

        if (
            !confirmation.isConfirmed
        ) {
            return;
        }

        try {
            setDeletingId(
                user.id
            );

            showLoadingAlert(
                'Menghapus User',
                'Mohon tunggu sebentar.'
            );

            const response =
                await api.delete(
                    `/admin/users/${user.id}`
                );

            closeAlert();

            await showSuccessAlert(
                'User Dihapus',
                response?.data?.message ||
                    'Data user berhasil dihapus.'
            );

            setExpandedUsers(
                (previousUsers) =>
                    previousUsers.filter(
                        (id) =>
                            id !== user.id
                    )
            );

            await fetchUsers(true);
        } catch (error) {
            console.error(
                'Delete user error:',
                error?.response?.data ||
                    error
            );

            closeAlert();

            await showErrorAlert(
                'Hapus Gagal',
                getBackendErrorMessage(
                    error,
                    'User gagal dihapus.'
                )
            );
        } finally {
            setDeletingId(null);
        }
    };

    const resetFilters = () => {
        setSearch('');
        setSelectedRole('all');
    };

    if (!canView) {
        return (
            <div className="card border-0 shadow-sm ui-radius-card">
                <div className="card-body p-5 text-center">
                    <div
                        className="mx-auto rounded-circle bg-danger-subtle text-danger d-flex align-items-center justify-content-center mb-4"
                        style={{
                            width: 88,
                            height: 88,
                        }}
                    >
                        <i className="bi bi-shield-lock-fill fs-1" />
                    </div>

                    <h3 className="fw-black mb-2">
                        Akses Ditolak
                    </h3>

                    <p className="text-muted mb-0">
                        Akun tidak memiliki permission
                        {' '}
                        <strong>
                            users.view
                        </strong>
                        {' '}
                        untuk melihat data pengguna.
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="container-fluid px-0">

            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                <div>
                    <h2 className="h5 fw-semibold mb-1">
                        Daftar User & Hak Akses
                    </h2>

                    <p className="small text-muted mb-0">
                        Kelola akun dan hak akses pengguna.
                    </p>
                </div>

                {canCreate && (
                    <Link
                        to="/admin/users/create"
                        className="btn btn-danger btn-sm px-3 py-2"
                    >
                        <i className="bi bi-plus-lg me-2" />
                        Tambah User
                    </Link>
                )}
            </div>

            {!canManage && (
                <div className="alert alert-light border small">
                    Anda memiliki akses untuk melihat daftar pengguna.
                    Perubahan akun mengikuti permission dan kewenangan akun Anda.
                </div>
            )}

            <section className="card border shadow-sm ui-radius-card">

                <div className="card-body p-3">

                    <div className="row g-3 align-items-end mb-3">

                        <div className="col-lg-6">
                            <label
                                htmlFor="users-search"
                                className="form-label small fw-semibold"
                            >
                                Cari User
                            </label>

                            <div className="input-group">
                                <span className="input-group-text bg-white">
                                    <i className="bi bi-search" />
                                </span>

                                <input
                                    id="users-search"
                                    type="search"
                                    className="form-control"
                                    placeholder="Nama, username, email, atau hak akses"
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                />
                            </div>
                        </div>

                        <div className="col-md-6 col-lg-3">
                            <label
                                htmlFor="users-role"
                                className="form-label small fw-semibold"
                            >
                                Role
                            </label>

                            <select
                                id="users-role"
                                className="form-select"
                                value={selectedRole}
                                onChange={(event) =>
                                    setSelectedRole(event.target.value)
                                }
                            >
                                <option value="all">
                                    Semua Role
                                </option>

                                {ROLE_OPTIONS.map((role) => (
                                    <option
                                        key={role.value}
                                        value={role.value}
                                    >
                                        {role.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-md-6 col-lg-3">
                            <div className="d-flex gap-2 justify-content-lg-end">
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={resetFilters}
                                >
                                    Reset
                                </button>

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => fetchUsers(true)}
                                    disabled={refreshing}
                                    aria-label="Muat ulang data user"
                                >
                                    {refreshing ? (
                                        <span className="spinner-border spinner-border-sm" />
                                    ) : (
                                        <i className="bi bi-arrow-clockwise" />
                                    )}
                                </button>
                            </div>
                        </div>

                    </div>

                    <div className="small text-muted mb-3">
                        Total pengguna: {summary.total}
                    </div>

                    {loading ? (
                        <div className="text-center py-5">
                            <div className="spinner-border spinner-border-sm text-danger" />
                            <div className="small text-muted mt-2">
                                Memuat data pengguna...
                            </div>
                        </div>
                    ) : (
                        <div className="table-responsive border ui-radius-panel">
                            <table
                                className="table table-hover align-middle small mb-0"
                                style={{ minWidth: 780 }}
                            >
                                <thead className="table-light">
                                    <tr>
                                        <th scope="col" className="ps-3 py-3">No.</th>
                                        <th scope="col">Nama / Username</th>
                                        <th scope="col">Email</th>
                                        <th scope="col">Role</th>
                                        <th scope="col" className="text-center">
                                            Hak Akses
                                        </th>
                                        <th scope="col">Dibuat</th>
                                        <th scope="col" className="text-end pe-3">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>

                                {filteredUsers.map((user, index) => {
                                    const roleConfig =
                                        getRoleConfig(user.role);

                                    const effectivePermissions =
                                        normalizePermissions(user.permissions);

                                    const storedPermissions =
                                        normalizePermissions(user.stored_permissions);

                                    const isCurrentAccount =
                                        Number(currentUser.id) === Number(user.id);

                                    const isExpanded =
                                        expandedUsers.includes(user.id);

                                    const isSuperadmin =
                                        user.role === 'superadmin' ||
                                        user.is_superadmin === true;

                                    return (
                                        <tbody key={user.id}>
                                            <tr>
                                                <td className="ps-3 py-3">
                                                    {index + 1}
                                                </td>

                                                <td>
                                                    <div className="fw-semibold">
                                                        {user.name}
                                                    </div>

                                                    <div className="text-muted">
                                                        @{user.username || '-'}
                                                    </div>

                                                    {isCurrentAccount && (
                                                        <div className="small text-muted">
                                                            Akun Anda
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="text-break">
                                                    {user.email || '-'}
                                                </td>

                                                <td>
                                                    {roleConfig.label}
                                                </td>

                                                <td className="text-center">
                                                    {isSuperadmin
                                                        ? 'Penuh'
                                                        : effectivePermissions.length}
                                                </td>

                                                <td>
                                                    {formatDateTime(user.created_at)}
                                                </td>

                                                <td className="text-end pe-3">
                                                    <div className="d-flex justify-content-end gap-1">
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-secondary"
                                                            title="Lihat hak akses"
                                                            aria-label={`Lihat hak akses ${user.name}`}
                                                            aria-expanded={isExpanded}
                                                            onClick={() =>
                                                                toggleExpandedUser(user.id)
                                                            }
                                                        >
                                                            <i className={`bi ${
                                                                isExpanded
                                                                    ? 'bi-chevron-up'
                                                                    : 'bi-eye'
                                                            }`} />
                                                        </button>

                                                        {user.can_edit === true && (
    <Link
        to={`/admin/users/${user.id}/edit`}
        className="btn btn-sm btn-outline-primary"
        title="Edit pengguna dan hak akses"
        aria-label={`Edit ${user.name}`}
    >
        <i className="bi bi-pencil-square" />
    </Link>
)}

{user.can_delete === true && (
    <button
        type="button"
        className="btn btn-sm btn-outline-danger"
        title="Hapus pengguna"
        aria-label={`Hapus ${user.name}`}
        disabled={
            isCurrentAccount ||
            deletingId === user.id
        }
        onClick={() => handleDelete(user)}
    >
        {deletingId === user.id ? (
            <span className="spinner-border spinner-border-sm" />
        ) : (
            <i className="bi bi-trash" />
        )}
    </button>
)}
                                                    </div>
                                                </td>
                                            </tr>

                                            {isExpanded && (
                                                <tr>
                                                    <td colSpan={7} className="bg-light p-3">
                                                        <h3 className="h6 mb-2">
                                                            Hak Akses — {user.name}
                                                        </h3>

                                                        {isSuperadmin && (
                                                            <p className="small mb-2">
                                                                Superadmin memiliki akses penuh.
                                                            </p>
                                                        )}

                                                        {effectivePermissions.length === 0 ? (
                                                            <div className="text-muted">
                                                                {isSuperadmin
                                                                    ? 'Akses diberikan berdasarkan role Superadmin.'
                                                                    : 'Belum memiliki hak akses.'}
                                                            </div>
                                                        ) : (
                                                            <table className="table table-sm align-middle bg-white border mb-0">
                                                                <thead className="table-light">
                                                                    <tr>
                                                                        <th scope="col">
                                                                            Nama Hak Akses
                                                                        </th>
                                                                        <th scope="col">
                                                                            Status
                                                                        </th>
                                                                    </tr>
                                                                </thead>

                                                                <tbody>
                                                                    {effectivePermissions.map((permission) => (
                                                                        <tr key={permission}>
                                                                            <td>
                                                                                {PERMISSION_LABELS[permission]?.label || permission}
                                                                            </td>
                                                                            <td>
                                                                                <i className="bi bi-check-circle text-success me-2" />

                                                                                {isSuperadmin
                                                                                    ? 'Akses penuh'
                                                                                    : storedPermissions.includes(permission)
                                                                                        ? 'Tersimpan'
                                                                                        : 'Turunan'}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        )}
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    );
                                })}

                                {filteredUsers.length === 0 && (
                                    <tbody>
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="text-center text-muted py-5"
                                            >
                                                Tidak ada pengguna yang sesuai dengan pencarian.
                                            </td>
                                        </tr>
                                    </tbody>
                                )}
                            </table>
                        </div>
                    )}

                    {!loading && (
                        <div className="small text-muted mt-3">
                            Menampilkan {filteredUsers.length} dari {users.length} pengguna.
                        </div>
                    )}

                </div>
            </section>
        </div>
    );
}