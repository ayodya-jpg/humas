/*
|--------------------------------------------------------------------------
| HUMAS - Automatic Access Synchronization
|--------------------------------------------------------------------------
|
| Backend Laravel merupakan sumber otorisasi utama.
| LocalStorage digunakan untuk menyesuaikan tampilan.
|
*/

const ACCESS_ROLES = new Set([
    'user',
    'admin',
    'admin_humas',
    'admin_sekpim',
    'superadmin',
]);

const normalizeAccessList = (items) => {
    if (!Array.isArray(items)) {
        return [];
    }

    return [...new Set(
        items
            .filter(item => typeof item === 'string')
            .map(item => item.trim())
            .filter(Boolean)
    )].sort();
};

const readUser = (storage) => {
    try {
        const user = JSON.parse(
            storage.getItem('admin_user') || '{}'
        );

        if (
            !user ||
            typeof user !== 'object' ||
            Array.isArray(user)
        ) {
            return {};
        }

        return user;
    } catch {
        return {};
    }
};

const sameList = (first, second) =>
    JSON.stringify(normalizeAccessList(first)) ===
    JSON.stringify(normalizeAccessList(second));

/*
 * Snapshot stabil untuk React.
 *
 * Perubahan nama atau foto profil saja tidak
 * menyebabkan halaman layanan dimuat ulang.
 */

export function readAccessVersion(storage) {
    const token = storage.getItem('admin_token');
    const user = readUser(storage);

    if (!token || user.id == null) {
        return 'anonymous';
    }

    return JSON.stringify([
        String(user.id),

        user.role || '',

        normalizeAccessList(user.permissions),
    ]);
}

/*
 * Memperbarui permission jika:
 *
 * - Token masih sama dengan request sebelumnya.
 * - ID pengguna masih sama.
 * - Response memiliki struktur permission valid.
 *
 * Response yang datang dari sesi login lama
 * tidak boleh menimpa sesi baru.
 */

export function syncAccessSnapshot(
    storage,
    requestToken,
    access
) {
    if (
        !requestToken ||
        storage.getItem('admin_token') !== requestToken
    ) {
        return false;
    }

    if (
        !access ||
        access.id == null ||
        !ACCESS_ROLES.has(access.role) ||
        !Array.isArray(access.permissions) ||
        !Array.isArray(access.stored_permissions) ||
        !access.permissions.every(
            item => typeof item === 'string'
        ) ||
        !access.stored_permissions.every(
            item => typeof item === 'string'
        )
    ) {
        return false;
    }

    const currentUser = readUser(storage);

    if (
        currentUser.id == null ||
        String(currentUser.id) !== String(access.id)
    ) {
        return false;
    }

    const permissions =
        normalizeAccessList(access.permissions);

    const storedPermissions =
        normalizeAccessList(access.stored_permissions);

    const isSuperadmin =
        access.role === 'superadmin';

    const changed =
        currentUser.role !== access.role ||

        !Array.isArray(currentUser.permissions) ||

        !Array.isArray(
            currentUser.stored_permissions
        ) ||

        !sameList(
            currentUser.permissions,
            permissions
        ) ||

        !sameList(
            currentUser.stored_permissions,
            storedPermissions
        ) ||

        currentUser.is_superadmin !== isSuperadmin;

    if (!changed) {
        return false;
    }

    /*
     * Pertahankan nama, email, profil,
     * dan informasi akun lainnya.
     */

    const updatedUser = {
        ...currentUser,

        role: access.role,

        permissions,

        stored_permissions: storedPermissions,

        is_superadmin: isSuperadmin,
    };

    storage.setItem(
        'admin_user',
        JSON.stringify(updatedUser)
    );

    return true;
}

/*
 * Event storage menangani perubahan lintas tab.
 * Event profile menangani perubahan tab yang sama.
 */

export function subscribeAccess(listener) {
    const onStorage = (event) => {
        if (
            event.key === null ||
            event.key === 'admin_user' ||
            event.key === 'admin_token'
        ) {
            listener();
        }
    };

    window.addEventListener(
        'storage',
        onStorage
    );

    window.addEventListener(
        'humas:profile:updated',
        listener
    );

    return () => {
        window.removeEventListener(
            'storage',
            onStorage
        );

        window.removeEventListener(
            'humas:profile:updated',
            listener
        );
    };
}

export function getAccessVersion() {
    return readAccessVersion(window.localStorage);
}