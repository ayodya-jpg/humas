import { getAreaHome } from './components/ProtectedRoute';
import { useLocation } from 'react-router-dom';
import {
    Navigate,
    Route,
    Routes,
} from 'react-router-dom';

import DashboardLayout from './layouts/DashboardLayout';

import ProtectedRoute, {
    getDefaultPath,
    getStoredUser,
} from './components/ProtectedRoute';

import ScrollToTop from './components/ScrollToTop';

import LoginPage from './pages/auth/LoginPage';
import Dashboard from './pages/Dashboard';

import UserManagementPage from './pages/users/UserManagementPage';
import UserFormPage from './pages/users/UserFormPage';

import CategoryManagementPage from './pages/categories/CategoryManagementPage';
import CategoryFormPage from './pages/categories/CategoryFormPage';

import ProductManagementPage from './pages/products/ProductManagementPage';
import ProductFormPage from './pages/products/ProductFormPage';

import MerchandiseApprovalPage from './pages/merchandise/MerchandiseApprovalPage';
import MerchandiseApprovalDetailPage from './pages/merchandise/MerchandiseApprovalDetailPage';

import BorrowingApprovalPage from './pages/borrowing/BorrowingApprovalPage';
import BorrowingApprovalDetailPage from './pages/borrowing/BorrowingApprovalDetailPage';

import HumasServiceApprovalPage from './pages/humas/HumasServiceApprovalPage';
import HumasServiceApprovalDetailPage from './pages/humas/HumasServiceApprovalDetailPage';
import HumasSettingsPage from './pages/humas/HumasSettingsPage';

import {
    ActionHistoryPage,
} from './pages/settings/MonitoringPages';


import ServiceContactsPage from './pages/settings/ServiceContactsPage';

import MerchandiseRequestPage from './pages/requests/MerchandiseRequestPage';
import HumasServiceRequestPage from './pages/requests/HumasServiceRequestPage';
import SekpimBorrowingRequestPage from './pages/requests/SekpimBorrowingRequestPage';

import MyRequestsPage from './pages/requests/MyRequestsPage';
import MyRequestDetailPage from './pages/requests/MyRequestDetailPage';

import DirectorSchedulePage from './pages/schedule/DirectorSchedulePage';
import UserServiceCalendarPage from './pages/schedule/UserServiceCalendarPage';
import EventScheduleActivityPage from './pages/schedule/EventScheduleActivityPage';

import DirectorateScheduleRequestPage from './pages/requests/DirectorateScheduleRequestPage';
import DirectorateScheduleApprovalPage from './pages/schedule/DirectorateScheduleApprovalPage';

import IntegratedCalendarPage from './pages/schedule/IntegratedCalendarPage';

import UnauthorizedPage from './pages/errors/UnauthorizedPage';
import NotFoundPage from './pages/errors/NotFoundPage';

import DeviceSessionsPage from './pages/settings/DeviceSessionsPage';

const USER_ROLES = [
    'user',
    'admin',
    'admin_humas',
    'admin_sekpim',
    'superadmin',
];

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

const SUPERADMIN_ROLES = [
    'superadmin',
];

function RoleRedirect() {
    const location = useLocation();
    const token = localStorage.getItem('admin_token');
    const currentUser = getStoredUser();

    if (!token || !currentUser?.role) {
        return <Navigate to="/login" replace />;
    }

    const path = location.pathname;

    const target = path === '/user' || path === '/user/'
        ? getAreaHome(currentUser, 'user')
        : path === '/admin' || path === '/admin/'
            ? getAreaHome(currentUser, 'admin')
            : getDefaultPath(currentUser);

    return <Navigate to={target} replace />;
}

function LegacyUserAreaRedirect() {
    const location = useLocation();

    const path = location.pathname.replace(
        /^\/admin(?=\/|$)/,
        '/user'
    );

    return (
        <Navigate
            to={`${path}${location.search}${location.hash}`}
            replace
        />
    );
}
function App() {
    return (
        <>
            <ScrollToTop />

            <Routes>
                {/* PUBLIC */}

                <Route
                    path="/login"
                    element={<LoginPage />}
                />

                <Route
                    path="/"
                    element={<RoleRedirect />}
                />

                <Route
                    path="/dashboard"
                    element={<RoleRedirect />}
                />

                {/* USER LAYOUT */}

                <Route
                    path="/user"
                    element={
                        <ProtectedRoute allowedRoles={USER_ROLES}>
                            <DashboardLayout />
                        </ProtectedRoute>
                    }
                >
                    <Route
                        index
                        element={<RoleRedirect />}
                    />

                    <Route
                        path="dashboard"
                        element={
                            <ProtectedRoute
                                allowedRoles={USER_ROLES}
                                requiredPermission="dashboard.view"
                            >
                                <Dashboard />
                            </ProtectedRoute>
                        }
                    />

                    {/* Perangkat Online - USER */}

                    <Route
                        path="online-devices"
                        element={
                            <ProtectedRoute allowedRoles={USER_ROLES}>
                                <DeviceSessionsPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Kalender semua layanan untuk USER */}

                    <Route
                        path="director-schedule"
                        element={
                            <ProtectedRoute allowedRoles={USER_ROLES}>
                                <UserServiceCalendarPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Request Jadwal Direktorat */}

                    <Route
                        path="request/directorate-schedule"
                        element={
                            <ProtectedRoute allowedRoles={USER_ROLES}>
                                <DirectorateScheduleRequestPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="unauthorized"
                        element={<UnauthorizedPage />}
                    />

                    {/* Merchandise */}

                    <Route
                        path="request/merchandise"
                        element={
                            <ProtectedRoute
                                allowedRoles={USER_ROLES}
                                requiredPermission="request.merchandise.create"
                            >
                                <MerchandiseRequestPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Layanan HUMAS */}

                    <Route
                        path="request/humas-service"
                        element={
                            <ProtectedRoute
                                allowedRoles={USER_ROLES}
                                requiredPermission="request.humas.create"
                            >
                                <HumasServiceRequestPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Layanan SEKPiM */}

                    <Route
                        path="request/sekpim-borrowing"
                        element={
                            <ProtectedRoute
                                allowedRoles={USER_ROLES}
                                requiredPermission="request.borrowing.create"
                            >
                                <SekpimBorrowingRequestPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Riwayat Pengajuan */}

                    <Route
                        path="my-requests"
                        element={
                            <ProtectedRoute
                                allowedRoles={USER_ROLES}
                                requiredPermission="request.history.view"
                            >
                                <MyRequestsPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="my-requests/:type/:id/detail"
                        element={
                            <ProtectedRoute
                                allowedRoles={USER_ROLES}
                                requiredPermission="request.history.view"
                            >
                                <MyRequestDetailPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="*"
                        element={<NotFoundPage />}
                    />
                </Route>

                {/* ADMIN LAYOUT */}

                <Route
                    path="/admin"
                    element={
                        <ProtectedRoute
                            allowedRoles={ADMIN_ROLES}
                            layoutOnly={true}
                        >
                            <DashboardLayout />
                        </ProtectedRoute>
                    }
                >
                    <Route
                        index
                        element={<RoleRedirect />}
                    />

                    {/* Dashboard */}

                    <Route
                        path="dashboard"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="dashboard.view"
                            >
                                <Dashboard />
                            </ProtectedRoute>
                        }
                    />

                    {/* Kalender Direktorat ADMIN */}

                    <Route
                        path="director-schedule"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission={[
                                    'schedule.details.view',
                                    'schedule.manage',
                                    'schedule.integrated.view',
                                    'schedule.content.view',
                                    'schedule.export',
                                ]}
                            >
                                <DirectorSchedulePage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Kalender Terintegrasi ADMIN */}

                    <Route
                        path="integrated-calendar"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="schedule.integrated.view"
                            >
                                <IntegratedCalendarPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Riwayat Aktivitas Jadwal */}

                    <Route
                        path="director-schedule/activity"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="schedule.activity.view"
                            >
                                <EventScheduleActivityPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Pengajuan Jadwal Direktorat */}

                    <Route
                        path="request/directorate-schedule"
                        element={<LegacyUserAreaRedirect />}
                    />

                    {/* Approval Jadwal Direktorat */}

                    <Route
                        path="director-schedule/requests"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.directorate.view"
                            >
                                <DirectorateScheduleApprovalPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="director-schedule/requests/:id"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.directorate.view"
                            >
                                <DirectorateScheduleApprovalPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="unauthorized"
                        element={<UnauthorizedPage />}
                    />

                    {/* Pengajuan Merchandise */}

                    <Route
                        path="request/merchandise"
                        element={<LegacyUserAreaRedirect />}
                    />

                    {/* Pengajuan HUMAS */}

                    <Route
                        path="request/humas-service"
                        element={<LegacyUserAreaRedirect />}
                    />

                    {/* Pengajuan SEKPiM */}

                    <Route
                        path="request/sekpim-borrowing"
                        element={<LegacyUserAreaRedirect />}
                    />

                    {/* Riwayat Pengajuan Pribadi */}

                    <Route
                        path="my-requests"
                        element={<LegacyUserAreaRedirect />}
                    />

                    <Route
                        path="my-requests/:type/:id/detail"
                        element={<LegacyUserAreaRedirect />}
                    />

                    {/* Approval Merchandise */}

                    <Route
                        path="orders"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.merchandise.view"
                            >
                                <MerchandiseApprovalPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="orders/:id"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.merchandise.view"
                            >
                                <MerchandiseApprovalDetailPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Approval HUMAS */}

                    <Route
                        path="humas-services"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.humas.view"
                            >
                                <HumasServiceApprovalPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="humas-services/:id"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.humas.view"
                            >
                                <HumasServiceApprovalDetailPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Pengaturan Layanan */}

                    <Route
                        path="humas-settings"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="settings.services.view"
                            >
                                <HumasSettingsPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="service-contacts"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="settings.contacts.view"
                            >
                                <ServiceContactsPage />
                            </ProtectedRoute>
                        }
                    />

                    

                    <Route
                        path="online-devices"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="monitoring.devices.view"
                            >
                                <DeviceSessionsPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="action-history"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="monitoring.actions.view"
                            >
                                <ActionHistoryPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Approval SEKPiM */}

                    <Route
                        path="borrow-requests"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.borrowing.view"
                            >
                                <BorrowingApprovalPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="borrow-requests/:id"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="approval.borrowing.view"
                            >
                                <BorrowingApprovalDetailPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Kategori */}

                    <Route
                        path="categories"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="categories.view"
                            >
                                <CategoryManagementPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="categories/create"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="categories.manage"
                            >
                                <CategoryFormPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="categories/:id/edit"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="categories.manage"
                            >
                                <CategoryFormPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Produk */}

                    <Route
                        path="products"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="products.view"
                            >
                                <ProductManagementPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="products/create"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="products.manage"
                            >
                                <ProductFormPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="products/:id/edit"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="products.manage"
                            >
                                <ProductFormPage />
                            </ProtectedRoute>
                        }
                    />

                    {/* Manajemen User */}

                    <Route
                        path="users"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission={[
                                    'users.view',
                                    'users.manage',
                                ]}
                            >
                                <UserManagementPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="users/create"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission="users.create"
                            >
                                <UserFormPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="users/:id/edit"
                        element={
                            <ProtectedRoute
                                allowedRoles={ADMIN_ROLES}
                                requiredPermission={[
                                    'users.update',
                                    'users.permissions.manage',
                                ]}
                            >
                                <UserFormPage />
                            </ProtectedRoute>
                        }
                    />

                    <Route
                        path="*"
                        element={<NotFoundPage />}
                    />
                </Route>

                {/* GLOBAL FALLBACK */}

                <Route
                    path="*"
                    element={<RoleRedirect />}
                />
            </Routes>
        </>
    );
}

export default App;
