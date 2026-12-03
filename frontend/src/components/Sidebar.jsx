import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import {
    Link,
    useLocation,
} from 'react-router-dom';

import api from '../api/axios';

import {
    getDefaultPath,
    getStoredUser,
    hasPermission,
} from './ProtectedRoute';

/*
|--------------------------------------------------------------------------
| KONSTANTA
|--------------------------------------------------------------------------
*/

const EMPTY_BADGES = {
    merchandisePending: 0,
    humasPending: 0,
    borrowingPending: 0,
    schedulePending: 0,
    lowStock: 0,
};

const ROLE_LABELS = {
    user: 'User',
    admin: 'Admin',
    admin_humas: 'Admin Humas',
    admin_sekpim: 'Admin SEKPiM',
    superadmin: 'Super Admin',
};

const ADMIN_ROLES = [
    'admin',
    'admin_humas',
    'admin_sekpim',
    'superadmin',
];

const SCHEDULE_APPROVAL_ROLES = [
    'admin',
    'superadmin',
];

/*
|--------------------------------------------------------------------------
| HELPER
|--------------------------------------------------------------------------
*/

const extractResponseData = (response) => {
    const payload = response?.data?.data;

    if (Array.isArray(payload)) {
        return payload;
    }

    if (payload && Array.isArray(payload.data)) {
        return payload.data;
    }

    return [];
};

const getRoleLabel = (role) =>
    ROLE_LABELS[role] || role || 'Pengguna';

/*
|--------------------------------------------------------------------------
| STRUKTUR MENU SIDEBAR
|--------------------------------------------------------------------------
|
| Seluruh menu layanan tetap dipertahankan.
|
| Perubahan:
| - Data User diganti nama menjadi Manajemen User.
| - Persetujuan pemulihan tetap berada di tab Manajemen User.
| - Profil & Keamanan berada dalam Manajemen Akun.
|
*/

const createMenuGroups = (
    basePath,
    canViewUsers = false
) => [
    {
        title: 'Utama',
        items: [
            {
                label: 'Dashboard',
                icon: 'bi-speedometer2',
                path: `${basePath}/dashboard`,
                permission: 'dashboard.view',
                badgeKey: null,
            },
            {
                label: 'Kalender Jadwal',
                icon: 'bi-calendar3',
                path: `${basePath}/director-schedule`,
                permission: null,
                publicAuthenticated: true,
                badgeKey: null,
            },
            {
                label: 'Riwayat Jadwal',
                icon: 'bi-clock-history',
                path: '/admin/director-schedule/activity',
                permission: 'schedule.activity.view',
                badgeKey: null,
            },
        ],
    },

    {
        title: 'Pengajuan Saya',
        items: [
            {
                label: 'Pengajuan Merchandise',
                icon: 'bi-cart-plus-fill',
                path: `${basePath}/request/merchandise`,
                permission: 'request.merchandise.create',
                badgeKey: null,
            },
            {
                label: 'Request Liputan Humas',
                icon: 'bi-camera-reels-fill',
                path: `${basePath}/request/humas-service`,
                permission: 'request.humas.create',
                badgeKey: null,
            },
            {
                label: 'Peminjaman SEKPiM',
                icon: 'bi-box-seam-fill',
                path: `${basePath}/request/sekpim-borrowing`,
                permission: 'request.borrowing.create',
                badgeKey: null,
            },
            {
                label: 'Request Jadwal Direktorat',
                icon: 'bi-calendar2-plus-fill',
                path: `${basePath}/request/directorate-schedule`,
                permission: null,
                publicAuthenticated: true,
                badgeKey: null,
            },
            {
                label: 'Riwayat Pengajuan',
                icon: 'bi-clock-history',
                path: `${basePath}/my-requests`,
                permission: 'request.history.view',
                badgeKey: null,
            },
        ],
    },

    {
        title: 'Layanan Humas',
        adminOnly: true,
        items: [
            {
                label: 'Approval Merchandise',
                icon: 'bi-gift-fill',
                path: '/admin/orders',
                permission: 'approval.merchandise.view',
                badgeKey: 'merchandisePending',
            },
            {
                label: 'Approval Liputan Humas',
                icon: 'bi-camera-reels-fill',
                path: '/admin/humas-services',
                permission: 'approval.humas.view',
                badgeKey: 'humasPending',
            },
        ],
    },

    {
        title: 'Layanan SEKPiM',
        adminOnly: true,
        items: [
            {
                label: 'Approval SEKPiM',
                icon: 'bi-clipboard-check-fill',
                path: '/admin/borrow-requests',
                permission: 'approval.borrowing.view',
                badgeKey: 'borrowingPending',
            },
        ],
    },

    {
        title: 'Layanan Direktorat',
        adminOnly: true,
        items: [
            {
                label: 'Approval Jadwal Direktorat',
                icon: 'bi-calendar2-check-fill',
                path: '/admin/director-schedule/requests',
                permission: 'approval.directorate.view',
                badgeKey: 'schedulePending',
            },
        ],
    },

    {
        title: 'Master Data',
        adminOnly: true,
        items: [
            {
                label: 'Data Kategori',
                icon: 'bi-tags-fill',
                path: '/admin/categories',
                permission: 'categories.view',
                badgeKey: null,
            },
            {
                label: 'Data Produk',
                icon: 'bi-boxes',
                path: '/admin/products',
                permission: 'products.view',
                badgeKey: 'lowStock',
            },
        ],
    },

    /*
    |--------------------------------------------------------------------------
    | MANAJEMEN SISTEM
    |--------------------------------------------------------------------------
    |
    | Menu ini khusus akun admin.
    |
    | Manajemen User menggunakan halaman terpadu:
    |
    | /admin/users
    |
    | Tab persetujuan pemulihan hanya akan
    | ditampilkan untuk role Superadmin.
    |
    */

    {
        title: basePath === '/user'
            ? 'Manajemen Akun'
            : 'Manajemen Sistem',

        items: [
            ...(basePath === '/admin' || canViewUsers
                ? [
                    {
                        label: 'Manajemen User',
                        icon: 'bi-people',
                        path: '/admin/users',
                        publicAuthenticated: true,
                        managementGroup: true,
                    },
                ]
                : []),

            {
                label: 'Pengaturan',
                icon: 'bi-gear',
                path: basePath === '/admin'
                    ? '/admin/humas-settings'
                    : '/user/account-security',
                publicAuthenticated: true,
                settingsGroup: true,
            },
        ],
    },

    /*
    |--------------------------------------------------------------------------
    | MANAJEMEN AKUN PRIBADI
    |--------------------------------------------------------------------------
    |
    | Berlaku untuk seluruh pengguna terautentikasi.
    |
    | User, Admin, dan Superadmin dapat:
    | - Mengedit profil pribadi
    | - Mengatur pertanyaan keamanan
    |
    | Tidak dapat mengubah role atau permission
    | melalui halaman profil pribadi.
    |
    */

    // {
    //     title: 'Manajemen Akun',//
    //     items: [
    //         {
    //             label: 'Profil & Keamanan',
    //             icon: 'bi-person-gear',
    //             path: `${basePath}/account-security`,
    //             permission: null,
    //             publicAuthenticated: true,
    //             badgeKey: null,
    //         },
    //     ],//
    // },
];

/*
|--------------------------------------------------------------------------
| PEMERIKSAAN MENU
|--------------------------------------------------------------------------
|
| Pemeriksaan ini hanya untuk tampilan sidebar.
|
| Keamanan akses sesungguhnya tetap wajib
| dilakukan di backend Laravel.
|
*/

const isItemAllowed = (item, currentUser) => {
    if (item.superadminOnly) {
        return currentUser?.role === 'superadmin';
    }

    if (item.scheduleApprovalOnly) {
        return SCHEDULE_APPROVAL_ROLES.includes(
            currentUser?.role
        );
    }

    if (item.adminRoleOnly) {
        return ADMIN_ROLES.includes(
            currentUser?.role
        );
    }

    if (item.publicAuthenticated) {
        return true;
    }

    return hasPermission(
        currentUser,
        item.permission
    );
};

/*
|--------------------------------------------------------------------------
| SIDEBAR COMPONENT
|--------------------------------------------------------------------------
*/

export default function Sidebar({
    sidebarOpen = false,
    setSidebarOpen = () => {},
    isSidebarOpen = false,
    setIsSidebarOpen = () => {},
}) {
    const location = useLocation();

    const [badges, setBadges] = useState(
        EMPTY_BADGES
    );

    const currentUser = getStoredUser();

    const role = currentUser?.role || 'user';

    const isUserRole = role === 'user';

    const basePath = isUserRole
        ? '/user'
        : '/admin';

    const defaultPath = getDefaultPath(
        currentUser
    );


    const pathname = location.pathname;

    const isUserManagementLocation =
        pathname === '/admin/users' ||
        pathname.startsWith('/admin/users/') ||
        pathname === '/admin/recovery-requests' ||
        pathname === '/admin/account-security';

    const isSettingsLocation =
        ((basePath === '/user'
            ? pathname === '/user/account-security'
            : (
                pathname === '/admin/humas-settings' ||
                pathname === '/admin/service-contacts'
            )) ||
        pathname === '/admin/login-history') ||
        pathname === '/user/online-devices' ||
        pathname === '/admin/online-devices' ||
        pathname === '/admin/action-history';

    const [settingsOpen, setSettingsOpen] =
        useState(isSettingsLocation);

    const [userMenuOpen, setUserMenuOpen] =
        useState(isUserManagementLocation);

    useEffect(() => {
        if (isSettingsLocation) {
            setSettingsOpen(true);
        }

        if (isUserManagementLocation) {
            setUserMenuOpen(true);
        }
    }, [
        pathname,
        location.search,
        isSettingsLocation,
        isUserManagementLocation,
    ]);

    const currentUserTab =
        new URLSearchParams(location.search).get('tab') ||
        'users';

    const canViewUsers =
        hasPermission(currentUser, [
            'users.view',
            'users.manage',
        ]);

    const renderSettingsLink = (
        path,
        label,
        active
    ) => (
        <Link
            key={path}
            to={path}
            onClick={closeSidebar}
            aria-current={active ? 'page' : undefined}
            className={`sidebar-link ${active ? 'active' : ''}`}
            style={{
                fontSize: 12,
                fontWeight: active ? 600 : 400,
                minHeight: 34,
                padding: '8px 12px',
                whiteSpace: 'normal',
                lineHeight: 1.5,
            }}
        >
            <span className="sidebar-link-text">
                {label}
            </span>
        </Link>
    );
    const isOpen =
        Boolean(sidebarOpen) ||
        Boolean(isSidebarOpen);

    const menuGroups = useMemo(
        () => createMenuGroups(
            basePath,
            canViewUsers
        ),
        [
            basePath,
            canViewUsers,
        ]
    );

    /*
    |--------------------------------------------------------------------------
    | PERMISSION BADGES
    |--------------------------------------------------------------------------
    */

    const canViewMerchandiseApproval = hasPermission(
        currentUser,
        'approval.merchandise.view'
    );

    const canViewHumasApproval = hasPermission(
        currentUser,
        'approval.humas.view'
    );

    const canViewBorrowingApproval = hasPermission(
        currentUser,
        'approval.borrowing.view'
    );

    const canViewProducts = hasPermission(
        currentUser,
        'products.view'
    );

    const canViewScheduleApproval = hasPermission(
        currentUser,
        'approval.directorate.view'
    );

    /*
    |--------------------------------------------------------------------------
    | LOAD BADGES
    |--------------------------------------------------------------------------
    |
    | Tetap mempertahankan badge approval
    | dan stok produk dari implementasi lama.
    |
    */

    const fetchBadgeData = useCallback(async () => {
        const token = localStorage.getItem(
            'admin_token'
        );

        if (!token) {
            setBadges(EMPTY_BADGES);
            return;
        }

        const requests = [];
        const requestKeys = [];

        if (canViewMerchandiseApproval) {
            requests.push(
                api.get('/orders')
            );

            requestKeys.push('orders');
        }

        if (canViewHumasApproval) {
            requests.push(
                api.get('/humas-service-requests')
            );

            requestKeys.push('humas');
        }

        if (canViewBorrowingApproval) {
            requests.push(
                api.get('/borrow-requests')
            );

            requestKeys.push('borrowing');
        }

        if (canViewProducts) {
            requests.push(
                api.get('/products')
            );

            requestKeys.push('products');
        }

        if (canViewScheduleApproval) {
            requests.push(
                api.get('/event-schedule-requests')
            );

            requestKeys.push('schedules');
        }

        if (requests.length === 0) {
            setBadges(EMPTY_BADGES);
            return;
        }

        try {
            const responses = await Promise.allSettled(
                requests
            );

            const resultMap = {};

            responses.forEach((result, index) => {
                const key = requestKeys[index];

                if (result.status === 'fulfilled') {
                    if (key === 'schedules') {
                        const payload =
                            result.value?.data?.data;

                        resultMap[key] =
                            Array.isArray(
                                payload?.requests
                            )
                                ? payload.requests
                                : [];
                    } else {
                        resultMap[key] =
                            extractResponseData(
                                result.value
                            );
                    }
                } else {
                    resultMap[key] = [];

                    console.error(
                        `Fetch sidebar badge ${key} error:`,
                        result.reason?.response?.data ||
                        result.reason
                    );
                }
            });

            const orders = resultMap.orders || [];

            const humasRequests =
                resultMap.humas || [];

            const borrowRequests =
                resultMap.borrowing || [];

            const products =
                resultMap.products || [];

            const scheduleRequests =
                resultMap.schedules || [];

            setBadges({
                merchandisePending: orders.filter(
                    (item) =>
                        item.status === 'pending'
                ).length,

                humasPending: humasRequests.filter(
                    (item) =>
                        item.status === 'pending'
                ).length,

                borrowingPending: borrowRequests.filter(
                    (item) =>
                        item.status === 'pending'
                ).length,

                schedulePending: scheduleRequests.filter(
                    (item) =>
                        item.status === 'pending'
                ).length,

                lowStock: products.filter(
                    (item) =>
                        Number(item.stock || 0) <= 5
                ).length,
            });
        } catch (error) {
            console.error(
                'Fetch sidebar badges error:',
                error?.response?.data || error
            );

            setBadges(EMPTY_BADGES);
        }
    }, [
        canViewMerchandiseApproval,
        canViewHumasApproval,
        canViewBorrowingApproval,
        canViewProducts,
        canViewScheduleApproval,
    ]);

    /*
    |--------------------------------------------------------------------------
    | REFRESH BADGE KETIKA HALAMAN BERUBAH
    |--------------------------------------------------------------------------
    */

    useEffect(() => {
        fetchBadgeData();
    }, [
        fetchBadgeData,
        location.pathname,
    ]);

    /*
    |--------------------------------------------------------------------------
    | REFRESH BADGE BERKALA
    |--------------------------------------------------------------------------
    */

    useEffect(() => {
        const intervalId = window.setInterval(
            fetchBadgeData,
            30000
        );

        return () => {
            window.clearInterval(
                intervalId
            );
        };
    }, [fetchBadgeData]);

    /*
    |--------------------------------------------------------------------------
    | FILTER MENU
    |--------------------------------------------------------------------------
    */

    const allowedGroups = useMemo(
        () =>
            menuGroups

                .map((group) => ({
                    ...group,

                    items: group.items.filter(
                        (item) =>
                            isItemAllowed(
                                item,
                                currentUser
                            )
                    ),
                }))
                .filter(
                    (group) =>
                        group.items.length > 0
                ),
        [
            menuGroups,
            currentUser,
            isUserRole,
        ]
    );

    /*
    |--------------------------------------------------------------------------
    | CLOSE SIDEBAR
    |--------------------------------------------------------------------------
    */

    const closeSidebar = () => {
        setSidebarOpen(false);
        setIsSidebarOpen(false);
    };

    /*
    |--------------------------------------------------------------------------
    | ACTIVE MENU
    |--------------------------------------------------------------------------
    |
    | Menu Manajemen User tetap aktif ketika
    | pengguna membuka tab profil/pemulihan
    | atau halaman edit user.
    |
    */

    const isActiveMenu = (item) => {

        if (item.path === `${basePath}/account-security`) {
            const pathname = location.pathname;

            if (basePath === '/user') {
                return pathname === '/user/account-security';
            }

            return (
                pathname === '/admin/account-security' ||
                pathname === '/admin/humas-settings' ||
                pathname === '/admin/users' ||
                pathname.startsWith('/admin/users/') ||
                pathname === '/admin/recovery-requests'
            );
        }

        if (
            item.path === `${basePath}/dashboard` ||
            item.path === `${basePath}/director-schedule`
        ) {
            return location.pathname === item.path;
        }

        if (item.path === '/admin/users') {
            return (
                location.pathname === '/admin/users' ||
                (
                    location.pathname.startsWith(
                        '/admin/users/'
                    ) &&
                    location.pathname !==
                        '/admin/users/create'
                )
            );
        }

        return (
            location.pathname === item.path ||
            location.pathname.startsWith(
                `${item.path}/`
            )
        );
    };

    /*
    |--------------------------------------------------------------------------
    | BADGE HELPERS
    |--------------------------------------------------------------------------
    */

    const getBadgeValue = (badgeKey) => {
        if (!badgeKey) {
            return 0;
        }

        return Number(
            badges[badgeKey] || 0
        );
    };

    const getBadgeClass = (badgeKey) => {
        if (badgeKey === 'lowStock') {
            return 'sidebar-badge-danger';
        }

        if (badgeKey === 'humasPending') {
            return 'sidebar-badge-warning';
        }

        if (badgeKey === 'borrowingPending') {
            return 'sidebar-badge-success';
        }

        if (badgeKey === 'schedulePending') {
            return 'sidebar-badge-warning';
        }

        return 'sidebar-badge-primary';
    };

    /*
    |--------------------------------------------------------------------------
    | RENDER
    |--------------------------------------------------------------------------
    */

    return (
        <>
            <aside
                className={`sidebar ${
                    isOpen ? 'show' : ''
                }`}
            >
                {/* BRAND */}

                <div className="sidebar-brand">
                    <Link
                        to={defaultPath}
                        className="sidebar-logo text-decoration-none"
                        onClick={closeSidebar}
                    >
                        <div className="sidebar-logo-mark">
                            <img
                                src="/images/logo-putih-tus.png"
                                alt="Telkom University Surabaya"
                                className="sidebar-logo-img"
                                onError={(event) => {
                                    event.currentTarget.style.display =
                                        'none';
                                }}
                            />

                            <span className="sidebar-logo-fallback">
                                <img
                                    src="/images/logo-putih-tus.png"
                                    alt="Telkom University Surabaya"
                                    className="sidebar-logo-img"
                                    onError={(event) => {
                                        event.currentTarget.style.display =
                                            'none';
                                    }}
                                />
                            </span>
                        </div>

                        <div>
                            <div className="sidebar-title">
                                HUMAS
                            </div>

                            <div className="sidebar-subtitle">
                                Tel-U Surabaya
                            </div>
                        </div>
                    </Link>

                    <button
                        type="button"
                        className="btn btn-sm btn-light d-lg-none rounded-circle"
                        onClick={closeSidebar}
                        aria-label="Tutup sidebar"
                    >
                        <i className="bi bi-x-lg" />
                    </button>
                </div>

                {/* USER INFO */}

                <div className="sidebar-user">
                    <div className="profile-avatar bg-white text-danger">
                        {(currentUser?.name || 'U')
                            .charAt(0)
                            .toUpperCase()}
                    </div>

                    <div className="min-w-0">
                        <div className="sidebar-user-name text-truncate">
                            {currentUser?.name ||
                                'Pengguna'}
                        </div>

                        <div className="sidebar-user-role">
                            {getRoleLabel(role)}
                        </div>
                    </div>
                </div>

                {/* SIDEBAR MENUS */}

                <nav className="sidebar-nav">
                    {allowedGroups.map((group) => (
                        <div
                            className="sidebar-group"
                            key={group.title}
                        >
                            <div className="sidebar-group-title">
                                {group.title}
                            </div>

                            <div className="sidebar-menu">
                                {group.items.map(
                                    (item) => {
                                        if (
                                            item.managementGroup ||
                                            item.settingsGroup
                                        ) {
                                            const isManagement =
                                                Boolean(item.managementGroup);

                                            const expanded =
                                                isManagement
                                                    ? userMenuOpen
                                                    : settingsOpen;

                                            const menuId =
                                                isManagement
                                                    ? 'sidebar-user-management'
                                                    : 'sidebar-system-settings';

                                            const toggleMenu = () => {
                                                if (isManagement) {
                                                    setUserMenuOpen(
                                                        (previous) => !previous
                                                    );
                                                } else {
                                                    setSettingsOpen(
                                                        (previous) => !previous
                                                    );
                                                }
                                            };

                                            return (
                                                <div key={menuId}>

                                                    <button
                                                        type="button"
                                                        className="sidebar-link w-100 border-0"
                                                        aria-expanded={expanded}
                                                        aria-controls={menuId}
                                                        onClick={toggleMenu}
                                                        style={{
                                                            textAlign: 'left',
                                                            background: 'transparent',
                                                        }}
                                                    >
                                                        <span className="sidebar-link-icon">
                                                            <i className={`bi ${item.icon}`} />
                                                        </span>

                                                        <span className="sidebar-link-text">
                                                            {item.label}
                                                        </span>

                                                        <i
                                                            className={`bi ${
                                                                expanded
                                                                    ? 'bi-chevron-up'
                                                                    : 'bi-chevron-down'
                                                            } ms-auto small`}
                                                        />
                                                    </button>

                                                    {expanded && (
                                                        <div
                                                            id={menuId}
                                                            className="ms-3 ps-2 mt-1 mb-2"
                                                            style={{
                                                                borderLeft:
                                                                    '1px solid rgba(255,255,255,.18)',
                                                            }}
                                                        >

                                                            {isManagement ? (
                                                                <>
                                                                    {canViewUsers && (
                                                                        <>
                                                                            {renderSettingsLink(
                                                                                '/admin/users',
                                                                                'Daftar User & Hak Akses',
                                                                                (
                                                                                    pathname === '/admin/users' &&
                                                                                    currentUserTab === 'users'
                                                                                ) ||
                                                                                pathname.startsWith('/admin/users/')
                                                                            )}

                                                                            {role === 'superadmin' && (
                                                                                <>
                                                                                    {renderSettingsLink(
                                                                                        '/admin/users?tab=profiles',
                                                                                        'Edit Profil User',
                                                                                        pathname === '/admin/users' &&
                                                                                        currentUserTab === 'profiles'
                                                                                    )}

                                                                                    {renderSettingsLink(
                                                                                        '/admin/users?tab=units',
                                                                                        'Manajemen Unit',
                                                                                        pathname === '/admin/users' &&
                                                                                        currentUserTab === 'units'
                                                                                    )}

                                                                                    {renderSettingsLink(

                                                                                        '/admin/users?tab=recovery',
                                                                                        'Persetujuan Pemulihan',
                                                                                        (
                                                                                            pathname === '/admin/users' &&
                                                                                            currentUserTab === 'recovery'
                                                                                        ) ||
                                                                                        pathname === '/admin/recovery-requests'
                                                                                    )}
                                                                                </>
                                                                            )}
                                                                        </>
                                                                    )}

                                                                    {renderSettingsLink(
                                                                        `${basePath}/account-security`,
                                                                        'Profil & Keamanan Saya',
                                                                        pathname === `${basePath}/account-security`
                                                                    )}
                                                                </>
                                                            ) : (
                                                                <>
                                                                    {renderSettingsLink(
                                                                        `${basePath}/online-devices`,
                                                                        'Perangkat Online',
                                                                        pathname === `${basePath}/online-devices`
                                                                    )}

                                                                    {(
                                                                            role === 'superadmin' ||
                                                                            hasPermission(currentUser, 'monitoring.actions.view')
                                                                        ) &&
                                                                        renderSettingsLink(
                                                                            '/admin/action-history',
                                                                            'Riwayat Tindakan',
                                                                            pathname === '/admin/action-history'
                                                                        )
                                                                    }

                                                                    {isUserRole ? (
                                                                        renderSettingsLink(
                                                                            '/user/account-security',
                                                                            'Profil & Keamanan',
                                                                            pathname === '/user/account-security'
                                                                        )
                                                                    ) : (
                                                                        <>
    {<>
    {renderSettingsLink(
        '/admin/humas-settings',
        'Pengaturan Layanan',
        pathname === '/admin/humas-settings'
    )}

    {currentUser?.role === 'superadmin' && (
        <>

        </>
    )}
</>}

    {role === 'superadmin' && renderSettingsLink(
        '/admin/service-contacts',
        'Kontak & PIC Layanan',
        pathname === '/admin/service-contacts'
    )}
</>
                                                                    )}
                                                                </>
                                                            )}

                                                        </div>
                                                    )}

                                                </div>
                                            );
                                        }
                                        const active =
                                            isActiveMenu(
                                                item
                                            );

                                        const badgeValue =
                                            getBadgeValue(
                                                item.badgeKey
                                            );

                                        return (
                                            <Link
                                                key={`${group.title}-${item.path}-${item.label}`}
                                                to={item.path}
                                                className={`sidebar-link ${
                                                    active
                                                        ? 'active'
                                                        : ''
                                                }`}
                                                onClick={closeSidebar}
                                            >
                                                <span className="sidebar-link-icon">
                                                    <i
                                                        className={`bi ${item.icon}`}
                                                    />
                                                </span>

                                                <span className="sidebar-link-text">
                                                    {item.label}
                                                </span>

                                                {badgeValue > 0 && (
                                                    <span
                                                        className={`sidebar-badge ${
                                                            getBadgeClass(
                                                                item.badgeKey
                                                            )
                                                        }`}
                                                    >
                                                        {badgeValue > 99
                                                            ? '99+'
                                                            : badgeValue}
                                                    </span>
                                                )}

                                                {active &&
                                                    badgeValue === 0 && (
                                                        <span className="sidebar-link-indicator">
                                                            <i className="bi bi-chevron-right" />
                                                        </span>
                                                    )}
                                            </Link>
                                        );
                                    }
                                )}
                            </div>
                        </div>
                    ))}

                    {/* EMPTY MENU */}

                    {allowedGroups.length === 0 && (
                        <div className="p-3">
                            <div className="alert alert-warning border-0 rounded-4 mb-0">
                                <div className="fw-bold mb-1">
                                    Tidak ada menu
                                </div>

                                <div className="small">
                                    Akun ini belum memiliki hak akses aktif.
                                </div>
                            </div>
                        </div>
                    )}
                </nav>

                {/* FOOTER */}

                <div className="sidebar-footer">
                    <div className="sidebar-footer-card">
                        <div className="fw-bold mb-1">
                            HUMAS &amp; SEKPiM
                        </div>

                        <div className="small">
                            Sistem layanan terpadu
                            Telkom University Surabaya.
                        </div>
                    </div>
                </div>
            </aside>

            {/* MOBILE BACKDROP */}

            {isOpen && (
                <button
                    type="button"
                    className="sidebar-backdrop d-lg-none"
                    onClick={closeSidebar}
                    aria-label="Tutup sidebar"
                />
            )}
        </>
    );
}
