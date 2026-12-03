
import React from 'react';
import ReactDOM from 'react-dom/client';

import {
    BrowserRouter,
    Navigate,
    Route,
    Routes,
    useLocation,
} from 'react-router-dom';

import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './App.css';

import App from './App.jsx';

import DashboardLayout from './layouts/DashboardLayout';

import ProtectedRoute from './components/ProtectedRoute';

import AccountManagementPage from './pages/account/AccountManagementPage';

import RecoveryPage from './pages/security/RecoveryPage';

import UserManagementHubPage from './pages/users/UserManagementHubPage';

/*
|--------------------------------------------------------------------------
| Konfigurasi Role
|--------------------------------------------------------------------------
*/

const ADMIN_ROLES = [
    'admin',
    'admin_humas',
    'admin_sekpim',
    'superadmin',
];

/*
|--------------------------------------------------------------------------
| Private Layout
|--------------------------------------------------------------------------
|
| Seluruh halaman internal tetap menggunakan
| ProtectedRoute dan DashboardLayout.
|
| Validasi akses tetap dilakukan oleh backend
| Laravel Sanctum.
|
*/

function PrivateLayout({
    allowedRoles,
    requiredPermission = null,
}) {
    return (
        <ProtectedRoute
            allowedRoles={allowedRoles}
            requiredPermission={requiredPermission}
        >
            <DashboardLayout />
        </ProtectedRoute>
    );
}

/*
|--------------------------------------------------------------------------
| Routing Utama
|--------------------------------------------------------------------------
*/

function RootRoutes() {
    const location = useLocation();

    const params = new URLSearchParams(
        location.search
    );

    const recoveryMode = params.get('mode');

    /*
    |--------------------------------------------------------------------------
    | Kompatibilitas Link Pemulihan Lama
    |--------------------------------------------------------------------------
    |
    | Seluruh link pemulihan lama diarahkan
    | ke halaman pemulihan yang baru.
    |
    | Tidak ada lagi pemulihan melalui email
    | maupun input kode pemulihan pribadi.
    |
    */

    if (
        location.pathname === '/login' &&
        ['forgot', 'reset'].includes(recoveryMode)
    ) {
        return (
            <Navigate
                to="/account/recovery"
                replace
            />
        );
    }

    return (
        <Routes>

            {/*
            |--------------------------------------------------------------------------
            | Pemulihan Password Publik
            |--------------------------------------------------------------------------
            |
            | Pengguna tidak perlu login.
            |
            | Pemulihan menggunakan:
            | - Username
            | - Pertanyaan keamanan
            | - Jawaban rahasia
            | - Persetujuan Superadmin
            |
            */}

            <Route
                path="/account/recovery"
                element={<RecoveryPage />}
            />

            {/*
            |--------------------------------------------------------------------------
            | Manajemen Akun User
            |--------------------------------------------------------------------------
            */}

            <Route
                path="/user/account-security"
                element={
                    <PrivateLayout
                        allowedRoles={['user']}
                    />
                }
            >
                <Route
                    index
                    element={
                        <AccountManagementPage />
                    }
                />
            </Route>

            {/*
            |--------------------------------------------------------------------------
            | Manajemen Akun Admin
            |--------------------------------------------------------------------------
            */}

            <Route
                path="/admin/account-security"
                element={
                    <PrivateLayout
                        allowedRoles={ADMIN_ROLES}
                    />
                }
            >
                <Route
                    index
                    element={
                        <AccountManagementPage />
                    }
                />
            </Route>

            {/*
            |--------------------------------------------------------------------------
            | Manajemen User Terpadu
            |--------------------------------------------------------------------------
            |
            | Tab yang tersedia:
            |
            | 1. Daftar User & Hak Akses
            | 2. Edit Profil User
            | 3. Persetujuan Pemulihan
            |
            | Akses tetap mengikuti permission.
            |
            */}

            <Route
                path="/admin/users"
                element={
                    <PrivateLayout
                        allowedRoles={ADMIN_ROLES}
                        requiredPermission={[
                            'users.view',
                            'users.manage',
                            'units.view',
                            'users.profiles.view',
                            'users.recovery.view',
                        ]}
                    />
                }
            >
                <Route
                    index
                    element={
                        <UserManagementHubPage />
                    }
                />
            </Route>

            {/*
            |--------------------------------------------------------------------------
            | Redirect Persetujuan Pemulihan Lama
            |--------------------------------------------------------------------------
            |
            | Khusus Superadmin.
            |
            */}

            <Route
                path="/admin/recovery-requests"
                element={
                    <ProtectedRoute
                        allowedRoles={['superadmin']}
                    >
                        <Navigate
                            to="/admin/users?tab=recovery"
                            replace
                        />
                    </ProtectedRoute>
                }
            />

            {/*
            |--------------------------------------------------------------------------
            | Routing Aplikasi Utama
            |--------------------------------------------------------------------------
            |
            | Seluruh halaman lainnya tetap
            | ditangani melalui App.jsx.
            |
            | - Login
            | - Dashboard
            | - Merchandise
            | - Layanan HUMAS
            | - Peminjaman SEKPiM
            | - Request Aset
            | - Jadwal Direktorat
            | - Kalender
            | - Approval
            | - Master Data
            |
            */}

            <Route
                path="/*"
                element={<App />}
            />

        </Routes>
    );
}

/*
|--------------------------------------------------------------------------
| Render Aplikasi
|--------------------------------------------------------------------------
*/

ReactDOM.createRoot(
    document.getElementById('root')
).render(
    <React.StrictMode>
        <BrowserRouter>
            <RootRoutes />
        </BrowserRouter>
    </React.StrictMode>
);
