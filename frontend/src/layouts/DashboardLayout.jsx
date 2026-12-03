import {
    MonitoringHeartbeat,
    RouteRequestActionHistory,
} from '../pages/settings/MonitoringPages';


import { useState } from 'react';
import { Outlet } from 'react-router-dom';

import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import Breadcrumbs from '../components/Breadcrumbs';
import {
    useAccessVersion,
} from '../components/ProtectedRoute';

export default function DashboardLayout() {

    const accessVersion = useAccessVersion();
    const [sidebarOpen, setSidebarOpen] =
        useState(false);

    return (
        <div className="dashboard-shell">

            <Sidebar
                key={`sidebar:${accessVersion}`}
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
                isSidebarOpen={sidebarOpen}
                setIsSidebarOpen={setSidebarOpen}
            />

            <div className="dashboard-main">

                <Topbar
                    key={`topbar:${accessVersion}`}
                    sidebarOpen={sidebarOpen}
                    setSidebarOpen={setSidebarOpen}
                    isSidebarOpen={sidebarOpen}
                    setIsSidebarOpen={setSidebarOpen}
                />

                <main className="dashboard-content">

                    <Breadcrumbs />

                    <MonitoringHeartbeat />

                    <Outlet key={`page:${accessVersion}`} />

                    <RouteRequestActionHistory key={`history:${accessVersion}`} />

                </main>

            </div>

        </div>
    );
}
