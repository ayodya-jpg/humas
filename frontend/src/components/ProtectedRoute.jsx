import { useSyncExternalStore } from 'react';

import {
    subscribeAccess,
    getAccessVersion,
} from '../utils/accessSession';

export function useAccessVersion() {
    return useSyncExternalStore(
        subscribeAccess,
        getAccessVersion,
        getAccessVersion
    );
}

import {
    Navigate,
    useLocation,
} from 'react-router-dom';

const ALL_AUTHENTICATED_ROLES = [
    'user',
    'admin',
    'admin_humas',
    'admin_sekpim',
    'superadmin',
];

const USER_ROLE =
    'user';

const SUPERADMIN_ROLE =
    'superadmin';

const IMPLIED_PERMISSIONS = {
    'dashboard.sla.export': [
        'dashboard.sla.view',
    ],

    'schedule.content.manage': ['schedule.content.view'],
    'schedule.content.export': ['schedule.content.view'],
    'schedule.manage': [
        'schedule.details.view',
    ],

    'schedule.integrated.view': [
        'schedule.details.view',
    ],

    'users.create': [
        'users.view',
    ],

    'users.update': [
        'users.view',
    ],

    'users.delete': [
        'users.view',
    ],

    'users.permissions.manage': [
        'users.view',
    ],


    'users.profiles.manage': [
        'users.profiles.view',
    ],

    'users.recovery.process': [
        'users.recovery.view',
    ],


    'settings.services.manage': [
        'settings.services.view',
    ],

    'settings.rules.manage': [
        'settings.services.view',
    ],

    'settings.contacts.manage': [
        'settings.contacts.view',
    ],

    'units.manage': [
        'units.view',
    ],

    'approval.directorate.process': [
        'approval.directorate.view',
    ],

    'monitoring.devices.revoke': [
        'monitoring.devices.view',
    ],

    'approval.merchandise.process': [
        'approval.merchandise.view',
    ],

    'approval.humas.process': [
        'approval.humas.view',
    ],

    'approval.borrowing.process': [
        'approval.borrowing.view',
    ],

    'categories.manage': [
        'categories.view',
    ],

    'products.manage': [
        'products.view',
    ],

    'users.manage': [
        'users.view',
    ],
};

/**
 * Mengambil data user dari localStorage secara aman.
 */
const getStoredUser = () => {
    try {
        const storedUser =
            localStorage.getItem(
                'admin_user'
            );

        if (!storedUser) {
            return {};
        }

        const parsedUser =
            JSON.parse(storedUser);

        if (
            !parsedUser ||
            typeof parsedUser !==
                'object' ||
            Array.isArray(parsedUser)
        ) {
            return {};
        }

        return parsedUser;
    } catch {
        return {};
    }
};

/**
 * Membersihkan daftar permission.
 */
const normalizePermissions = (
    permissions
) => {
    if (
        !Array.isArray(
            permissions
        )
    ) {
        return [];
    }

    return [
        ...new Set(
            permissions
                .filter(
                    (permission) =>
                        typeof permission ===
                            'string' &&
                        permission.trim() !==
                            ''
                )
                .map(
                    (permission) =>
                        permission.trim()
                )
        ),
    ];
};

/**
 * Menambahkan permission turunan.
 *
 * Contoh:
 * products.manage otomatis memiliki products.view.
 */
const expandPermissions = (
    permissions
) => {
    let expandedPermissions =
        normalizePermissions(
            permissions
        );

    let changed = true;

    while (changed) {
        const beforeCount =
            expandedPermissions.length;

        Object.entries(
            IMPLIED_PERMISSIONS
        ).forEach(
            ([
                parentPermission,
                childPermissions,
            ]) => {
                if (
                    !expandedPermissions.includes(
                        parentPermission
                    )
                ) {
                    return;
                }

                expandedPermissions = [
                    ...expandedPermissions,
                    ...childPermissions,
                ];
            }
        );

        expandedPermissions =
            normalizePermissions(
                expandedPermissions
            );

        changed =
            expandedPermissions.length >
            beforeCount;
    }

    return expandedPermissions;
};

/**
 * Mengambil permission efektif user.
 */
const getUserPermissions = (
    currentUser
) => {
    if (
        currentUser?.role ===
        SUPERADMIN_ROLE
    ) {
        return [
            '*',
        ];
    }

    return expandPermissions(
        currentUser?.permissions
    );
};

/**
 * Memeriksa satu permission atau salah satu permission.
 *
 * String:
 * requiredPermission="products.view"
 *
 * Array:
 * requiredPermission={[
 *     'products.view',
 *     'products.manage',
 * ]}
 *
 * Array menggunakan logika OR.
 */
const hasPermission = (
    currentUser,
    requiredPermission
) => {
    if (!requiredPermission) {
        return true;
    }

    if (
        currentUser?.role ===
        SUPERADMIN_ROLE
    ) {
        return true;
    }

    const permissions =
        getUserPermissions(
            currentUser
        );

    if (
        Array.isArray(
            requiredPermission
        )
    ) {
        const normalizedRequirements =
            normalizePermissions(
                requiredPermission
            );

        if (
            normalizedRequirements.length ===
            0
        ) {
            return true;
        }

        return normalizedRequirements.some(
            (permission) =>
                permissions.includes(
                    permission
                )
        );
    }

    if (
        typeof requiredPermission !==
            'string' ||
        requiredPermission.trim() ===
            ''
    ) {
        return true;
    }

    return permissions.includes(
        requiredPermission.trim()
    );
};

/**
 * Memeriksa seluruh permission.
 *
 * Array menggunakan logika AND.
 */
const hasAllPermissions = (
    currentUser,
    requiredPermissions
) => {
    if (
        !Array.isArray(
            requiredPermissions
        ) ||
        requiredPermissions.length ===
            0
    ) {
        return true;
    }

    if (
        currentUser?.role ===
        SUPERADMIN_ROLE
    ) {
        return true;
    }

    const permissions =
        getUserPermissions(
            currentUser
        );

    const normalizedRequirements =
        normalizePermissions(
            requiredPermissions
        );

    if (
        normalizedRequirements.length ===
        0
    ) {
        return true;
    }

    return normalizedRequirements.every(
        (permission) =>
            permissions.includes(
                permission
            )
    );
};

/**
 * Memeriksa apakah path merupakan area user.
 */
/*
|--------------------------------------------------------------------------
| DELEGATED ADMIN FEATURES
|--------------------------------------------------------------------------
|
| Prefix /admin digunakan untuk lokasi halaman.
| Prefix tersebut bukan penentu kewenangan pengguna.
|
*/

const DELEGATED_ADMIN_ROUTES = [
    {
        pattern: /^\/admin\/users\/create\/?$/,
        permission: 'users.create',
    },
    {
        pattern: /^\/admin\/users\/\d+\/edit\/?$/,
        permission: [
            'users.update',
            'users.permissions.manage',
        ],
    },

    {
        pattern: /^\/admin\/humas-settings\/?$/,
        permission: 'settings.services.view',
        path: '/admin/humas-settings',
    },
    {
        pattern: /^\/admin\/service-contacts\/?$/,
        permission: 'settings.contacts.view',
        path: '/admin/service-contacts',
    },

    {
        pattern: /^\/admin\/director-schedule\/requests(?:\/[1-9]\d*)?\/?$/,
        permission: 'approval.directorate.view',
        path: '/admin/director-schedule/requests',
    },
    {
        pattern: /^\/admin\/director-schedule\/activity\/?$/,
        permission: 'schedule.activity.view',
        path: '/admin/director-schedule/activity',
    },

    {
        pattern: /^\/admin\/orders(?:\/\d+)?\/?$/,
        permission: 'approval.merchandise.view',
        path: '/admin/orders',
    },
    {
        pattern: /^\/admin\/humas-services(?:\/\d+)?\/?$/,
        permission: 'approval.humas.view',
        path: '/admin/humas-services',
    },
    {
        pattern: /^\/admin\/borrow-requests(?:\/\d+)?\/?$/,
        permission: 'approval.borrowing.view',
        path: '/admin/borrow-requests',
    },
    {
        pattern: /^\/admin\/categories\/?$/,
        permission: 'categories.view',
        path: '/admin/categories',
    },
    {
        pattern: /^\/admin\/categories\/(?:create|\d+\/edit)\/?$/,
        permission: 'categories.manage',
    },
    {
        pattern: /^\/admin\/products\/?$/,
        permission: 'products.view',
        path: '/admin/products',
    },
    {
        pattern: /^\/admin\/products\/(?:create|\d+\/edit)\/?$/,
        permission: 'products.manage',
    },
    {
        pattern: /^\/admin\/users\/?$/,
        permission: [
            'users.view',
            'users.manage',
            'units.view',
            'users.profiles.view',
            'users.recovery.view',
        ],
        path: '/admin/users',
    },
    {
        pattern: /^\/admin\/action-history\/?$/,
        permission: 'monitoring.actions.view',
        path: '/admin/action-history',
    },
];

const canAccessDelegatedAdminPath = (
    currentUser,
    pathname
) => {
    const matchedRoute =
        DELEGATED_ADMIN_ROUTES.find(
            (route) =>
                route.pattern.test(pathname)
        );

    if (!matchedRoute) {
        return false;
    }

    return hasPermission(
        currentUser,
        matchedRoute.permission
    );
};

const isUserArea = (
    pathname
) => {
    return (
        pathname === '/user' ||
        pathname.startsWith(
            '/user/'
        )
    );
};

/**
 * Memeriksa apakah path merupakan area admin.
 */
const isAdminArea = (
    pathname
) => {
    return (
        pathname === '/admin' ||
        pathname.startsWith(
            '/admin/'
        )
    );
};

/**
 * Path unauthorized berdasarkan role.
 */
const getUnauthorizedPath = (
    role
) => {
    return role ===
        USER_ROLE
        ? '/user/unauthorized'
        : '/admin/unauthorized';
};

/**
 * Path dashboard berdasarkan role.
 */
const getDashboardPath = (
    role
) => {
    return role ===
        USER_ROLE
        ? '/user/dashboard'
        : '/admin/dashboard';
};

/**
 * Menentukan halaman awal berdasarkan permission user.
 *
 * Hal ini mencegah akun tanpa dashboard.view terus diarahkan
 * ke dashboard lalu masuk halaman unauthorized berulang kali.
 */
const ADMIN_AREA_ENTRIES = [
    {
        path: '/admin/orders',
        permission: 'approval.merchandise.view',
    },
    {
        path: '/admin/humas-services',
        permission: 'approval.humas.view',
    },
    {
        path: '/admin/borrow-requests',
        permission: 'approval.borrowing.view',
    },
    {
        path: '/admin/director-schedule/requests',
        permission: 'approval.directorate.view',
    },
    {
        path: '/admin/director-schedule',
        permission: [
            'schedule.details.view',
            'schedule.manage',
            'schedule.integrated.view',
                                    'schedule.content.view',
                                    'schedule.export',
        ],
    },
    {
        path: '/admin/director-schedule/activity',
        permission: 'schedule.activity.view',
    },
    {
        path: '/admin/categories',
        permission: 'categories.view',
    },
    {
        path: '/admin/products',
        permission: 'products.view',
    },
    {
        path: '/admin/users',
        permission: ['users.view', 'users.manage'],
    },
    {
        path: '/admin/users?tab=profiles',
        permission: 'users.profiles.view',
    },
    {
        path: '/admin/users?tab=units',
        permission: 'units.view',
    },
    {
        path: '/admin/users?tab=recovery',
        permission: 'users.recovery.view',
    },
    {
        path: '/admin/humas-settings',
        permission: 'settings.services.view',
    },
    {
        path: '/admin/service-contacts',
        permission: 'settings.contacts.view',
    },
    {
        path: '/admin/online-devices',
        permission: 'monitoring.devices.view',
    },
    {
        path: '/admin/action-history',
        permission: 'monitoring.actions.view',
    },
];

export function canAccessAdminArea(user) {
    if (
        !user ||
        !ALL_AUTHENTICATED_ROLES.includes(user.role)
    ) {
        return false;
    }

    if (user.role === 'superadmin') {
        return true;
    }

    if (
        user.role !== 'user' &&
        hasPermission(user, 'dashboard.view')
    ) {
        return true;
    }

    return ADMIN_AREA_ENTRIES.some(entry =>
        hasPermission(user, entry.permission)
    );
}

export function getAreaHome(user, area = 'user') {
    if (area === 'admin' && canAccessAdminArea(user)) {

        if (hasPermission(user, 'dashboard.view')) {
            return '/admin/dashboard';
        }

        const entry = ADMIN_AREA_ENTRIES.find(item =>
            hasPermission(user, item.permission)
        );

        return entry?.path || '/admin/unauthorized';
    }

    if (hasPermission(user, 'dashboard.view')) {
        return '/user/dashboard';
    }

    return '/user/director-schedule';
}

const getDefaultPath = (currentUser) => {
    if (
        !currentUser?.role ||
        !ALL_AUTHENTICATED_ROLES.includes(currentUser.role)
    ) {
        return '/login';
    }

    return getAreaHome(
        currentUser,
        currentUser.role !== 'user' &&
        canAccessAdminArea(currentUser)
            ? 'admin'
            : 'user'
    );
};

/**
 * Menghapus sesi lokal yang tidak valid.
 */
const clearLocalSession = () => {
    localStorage.removeItem(
        'admin_token'
    );

    localStorage.removeItem(
        'admin_user'
    );
};

/*
|--------------------------------------------------------------------------
| Central Route Authorization
|--------------------------------------------------------------------------
|
| Role digunakan untuk identitas dan akses khusus.
| Permission digunakan untuk menentukan akses fitur.
|
| Layout admin dapat digunakan oleh User yang
| membuka fitur yang didelegasikan.
|
| Setiap halaman tetap memeriksa permission sendiri.
|
*/

function resolveRouteAccess({
    role,
    pathname,
    allowedRoles = [],
    layoutOnly = false,
    permissionDeclared = false,
    permissionGranted = false,
}) {
    if (
        !permissionGranted ||
        !ALL_AUTHENTICATED_ROLES.includes(role)
    ) {
        return false;
    }

    const currentUser = getStoredUser();

    const roles = Array.isArray(allowedRoles)
        ? allowedRoles
        : [];

    const adminArea =
        pathname === '/admin' ||
        pathname.startsWith('/admin/');

    const userArea =
        pathname === '/user' ||
        pathname.startsWith('/user/');

    /*
     * User Area dapat digunakan seluruh role.
     * Permission masing-masing halaman tetap diperiksa.
     */

    if (userArea) {
        return roles.length === 0 ||
            roles.includes(role);
    }

    if (adminArea) {

        if (!canAccessAdminArea(currentUser)) {
            return false;
        }

        if (roles.includes(role)) {
            return true;
        }

        /*
         * User yang memperoleh izin administratif
         * dapat mengakses halaman admin terkait.
         */

        if (role === 'user') {
            const delegatedRoles = [
                'admin',
                'admin_humas',
                'admin_sekpim',
                'superadmin',
            ].every(item => roles.includes(item));

            return delegatedRoles &&
                (layoutOnly || permissionDeclared);
        }

        return false;
    }

    return roles.length === 0 ||
        roles.includes(role);
}
export default function ProtectedRoute({
    children,

    allowedRoles = ALL_AUTHENTICATED_ROLES,

    requiredPermission = null,

    requiredPermissions = [],

    layoutOnly = false,
}) {
    const location = useLocation();

    useAccessVersion();

    const token = localStorage.getItem('admin_token');

    const currentUser = getStoredUser();

    const role = currentUser?.role;

    if (
        !token ||
        !ALL_AUTHENTICATED_ROLES.includes(role)
    ) {
        if (token) {
            clearLocalSession();
        }

        return (
            <Navigate
                to="/login"
                replace
                state={{
                    from: location.pathname,
                }}
            />
        );
    }

    const permissionDeclared =
        (
            typeof requiredPermission === 'string' &&
            requiredPermission.trim() !== ''
        ) ||
        normalizePermissions(
            requiredPermission
        ).length > 0 ||
        normalizePermissions(
            requiredPermissions
        ).length > 0;

    const permissionGranted =
        hasPermission(
            currentUser,
            requiredPermission
        ) &&
        hasAllPermissions(
            currentUser,
            requiredPermissions
        );

    const allowed = resolveRouteAccess({
        role,
        pathname: location.pathname,
        allowedRoles,
        layoutOnly,
        permissionDeclared,
        permissionGranted,
    });

    if (!allowed) {
        return (
            <Navigate
                to={
    location.pathname.startsWith('/admin') &&
    canAccessAdminArea(currentUser)
        ? '/admin/unauthorized'
        : '/user/unauthorized'
}
                replace
                state={{
                    from: location.pathname,
                }}
            />
        );
    }

    return children;
}

export {
    canAccessDelegatedAdminPath,
    ALL_AUTHENTICATED_ROLES,
    IMPLIED_PERMISSIONS,
    expandPermissions,
    getDashboardPath,
    getDefaultPath,
    getStoredUser,
    getUserPermissions,
    hasAllPermissions,
    hasPermission,
    normalizePermissions,
};