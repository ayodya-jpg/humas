import CompactListTable, { CompactStatus, CompactPrimary, CompactNote } from '../../components/CompactListTable';
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import {
    Link,
    Navigate,
} from 'react-router-dom';

import api from '../../api/axios';

import {
    getDefaultPath,
    getStoredUser,
    hasPermission,
} from '../../components/ProtectedRoute';

import {
    showErrorAlert,
} from '../../utils/sweetAlert';

const STATUS_OPTIONS = [
    {
        key: 'all',
        label: 'Semua',
        icon: 'bi-collection-fill',
    },
    {
        key: 'pending',
        label: 'Menunggu',
        icon: 'bi-hourglass-split',
    },
    {
        key: 'approved',
        label: 'Disetujui',
        icon: 'bi-check-circle-fill',
    },
    {
        key: 'rejected',
        label: 'Ditolak',
        icon: 'bi-x-circle-fill',
    },
    {
        key: 'completed',
        label: 'Selesai',
        icon: 'bi-patch-check-fill',
    },
];

const STATUS_CONFIG = {
    pending: {
        label: 'Menunggu',
        className: 'status-pending',
    },
    approved: {
        label: 'Disetujui',
        className: 'status-approved',
    },
    rejected: {
        label: 'Ditolak',
        className: 'status-rejected',
    },
    completed: {
        label: 'Selesai',
        className: 'status-completed',
    },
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

const getBackendErrorMessage = (
    error,
    fallbackMessage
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

    return (
        responseData?.message ||
        fallbackMessage
    );
};

const formatDate = (date) => {
    if (!date) {
        return '-';
    }

    if (
        typeof date === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(
            date
        )
    ) {
        const [
            year,
            month,
            day,
        ] = date
            .split('-')
            .map(Number);

        return new Date(
            year,
            month - 1,
            day
        ).toLocaleDateString(
            'id-ID',
            {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
            }
        );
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

    return parsedDate.toLocaleDateString(
        'id-ID',
        {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        }
    );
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
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        }
    );
};

const getStatusConfig = (status) => {
    return (
        STATUS_CONFIG[status] || {
            label:
                status ||
                'Tidak diketahui',
            className:
                'status-secondary',
        }
    );
};

export default function MerchandiseApprovalPage() {
    const currentUser =
        getStoredUser();

    const defaultPath =
        getDefaultPath(
            currentUser
        );

    const canView =
        hasPermission(
            currentUser,
            'approval.merchandise.view'
        );

    const [
        orders,
        setOrders,
    ] = useState([]);

    const [
        selectedStatus,
        setSelectedStatus,
    ] = useState('all');

    const [
        search,
        setSearch,
    ] = useState('');

    const [
        loading,
        setLoading,
    ] = useState(true);

    const [
        refreshing,
        setRefreshing,
    ] = useState(false);

    const fetchOrders =
        useCallback(
            async (
                refresh = false
            ) => {
                if (!canView) {
                    setLoading(false);
                    setRefreshing(false);
                    setOrders([]);

                    return;
                }

                try {
                    if (refresh) {
                        setRefreshing(true);
                    } else {
                        setLoading(true);
                    }

                    const response =
                        await api.get(
                            '/orders'
                        );

                    setOrders(
                        extractArray(
                            response
                        )
                    );
                } catch (error) {
                    console.error(
                        'Fetch merchandise approval error:',
                        error?.response?.data ||
                            error
                    );

                    setOrders([]);

                    await showErrorAlert(
                        'Gagal Memuat Data',
                        getBackendErrorMessage(
                            error,
                            'Data approval merchandise gagal dimuat.'
                        )
                    );
                } finally {
                    setLoading(false);
                    setRefreshing(false);
                }
            },
            [canView]
        );

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    const filteredOrders =
        useMemo(() => {
            const searchValue =
                search
                    .trim()
                    .toLowerCase();

            return orders.filter(
                (order) => {
                    const matchStatus =
                        selectedStatus ===
                            'all' ||
                        order.status ===
                            selectedStatus;

                    const searchableText = [
                        order.order_code,
                        order.event_name,
                        order.institution_name,
                        order.guest_name,
                        order.guest_position,
                        order.user?.name,
                        order.user?.username,
                        order.user_note,
                        order.admin_note,
                    ]
                        .filter(Boolean)
                        .join(' ')
                        .toLowerCase();

                    const matchSearch =
                        !searchValue ||
                        searchableText.includes(
                            searchValue
                        );

                    return (
                        matchStatus &&
                        matchSearch
                    );
                }
            );
        }, [
            orders,
            selectedStatus,
            search,
        ]);

    const summary =
        useMemo(() => {
            return STATUS_OPTIONS.reduce(
                (
                    result,
                    status
                ) => {
                    result[status.key] =
                        status.key ===
                        'all'
                            ? orders.length
                            : orders.filter(
                                (order) =>
                                    order.status ===
                                    status.key
                            ).length;

                    return result;
                },
                {}
            );
        }, [orders]);

    const resetFilters = () => {
        setSearch('');
        setSelectedStatus('all');
    };

    if (!canView) {
        return (
            <Navigate
                to={defaultPath}
                replace
            />
        );
    }

    return (
        <div className="container-fluid px-0">
            <section
                className="card border-0 shadow-sm ui-radius-card overflow-hidden mb-4"
                style={{
                    background:
                        'linear-gradient(135deg, rgba(37,99,235,0.95), rgba(15,23,42,0.98))',
                }}
            >
                <div className="card-body p-4 p-lg-5 text-white">
                    <div className="row align-items-center g-4">
                        <div className="col-lg-8">
                            <span className="badge rounded-pill text-bg-light text-primary px-3 py-2 mb-3">
                                Approval Merchandise
                            </span>

                            <h1 className="display-6 fw-black mb-3">
                                Daftar pengajuan merchandise.
                            </h1>

                            <p
                                className="mb-0 text-white-50"
                                style={{
                                    maxWidth: 760,
                                    lineHeight: 1.8,
                                }}
                            >
                                Periksa pengajuan, informasi tamu, lampiran,
                                item merchandise, dan status proses pada halaman detail.
                            </p>
                        </div>

                        <div className="col-lg-4">
                            <div className="row g-3">
                                <div className="col-6">
                                    <div className="bg-white bg-opacity-10 ui-radius-panel p-3 h-100">
                                        <div className="fs-3 fw-black">
                                            {summary.all || 0}
                                        </div>

                                        <div className="small text-white-50">
                                            Total
                                        </div>
                                    </div>
                                </div>

                                <div className="col-6">
                                    <div className="bg-white bg-opacity-10 ui-radius-panel p-3 h-100">
                                        <div className="fs-3 fw-black">
                                            {summary.pending || 0}
                                        </div>

                                        <div className="small text-white-50">
                                            Menunggu
                                        </div>
                                    </div>
                                </div>

                                <div className="col-6">
                                    <div className="bg-white bg-opacity-10 ui-radius-panel p-3 h-100">
                                        <div className="fs-3 fw-black">
                                            {summary.approved || 0}
                                        </div>

                                        <div className="small text-white-50">
                                            Disetujui
                                        </div>
                                    </div>
                                </div>

                                <div className="col-6">
                                    <div className="bg-white bg-opacity-10 ui-radius-panel p-3 h-100">
                                        <div className="fs-3 fw-black">
                                            {summary.completed || 0}
                                        </div>

                                        <div className="small text-white-50">
                                            Selesai
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="card border-0 shadow-sm ui-radius-card mb-4">
                <div className="card-body p-4">
                    <div className="row g-3 align-items-end">
                        <div className="col-lg-5">
                            <label className="form-label fw-bold">
                                Cari pengajuan
                            </label>

                            <div className="input-group">
                                <span className="input-group-text">
                                    <i className="bi bi-search" />
                                </span>

                                <input
                                    type="search"
                                    className="form-control"
                                    placeholder="Kode, kegiatan, instansi, tamu, pemohon..."
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(
                                            event.target.value
                                        )
                                    }
                                />
                            </div>
                        </div>

                        <div className="col-lg-7">
                            <label className="form-label fw-bold">
                                Filter status
                            </label>

                            <div className="d-flex flex-wrap gap-2">
                                <select
    className="form-select"
    aria-label="Filter status pengajuan"
    value={selectedStatus}
    onChange={event =>
        setSelectedStatus(event.target.value)
    }
>
    {STATUS_OPTIONS.map(item => (
        <option key={item.key} value={item.key}>
            {item.label} ({summary[item.key] || 0})
        </option>
    ))}
</select>
                            </div>
                        </div>
                    </div>

                    <div className="d-flex flex-wrap justify-content-end gap-2 mt-3">
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary ui-radius-control"
                            onClick={resetFilters}
                        >
                            <i className="bi bi-arrow-counterclockwise me-2" />

                            Reset Filter
                        </button>

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-primary ui-radius-control"
                            onClick={() =>
                                fetchOrders(true)
                            }
                            disabled={refreshing}
                        >
                            {refreshing ? (
                                <>
                                    <span className="spinner-border spinner-border-sm me-2" />

                                    Memuat...
                                </>
                            ) : (
                                <>
                                    <i className="bi bi-arrow-clockwise me-2" />

                                    Refresh
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </section>

            {loading ? (
                <div className="card border-0 shadow-sm ui-radius-card">
                    <div className="card-body p-5 text-center">
                        <div className="spinner-border text-primary mb-3" />

                        <p className="text-muted mb-0">
                            Memuat data approval merchandise...
                        </p>
                    </div>
                </div>
            ) : filteredOrders.length ===
              0 ? (
                <div className="card border-0 shadow-sm ui-radius-card">
                    <div className="card-body p-5 text-center">
                        <div
                            className="mx-auto mb-3 d-flex align-items-center justify-content-center ui-radius-panel bg-light text-secondary"
                            style={{
                                width: 76,
                                height: 76,
                            }}
                        >
                            <i className="bi bi-inbox fs-1" />
                        </div>

                        <h5 className="fw-black mb-2">
                            Data tidak ditemukan
                        </h5>

                        <p className="text-muted mb-3">
                            Tidak ada pengajuan berdasarkan filter yang dipilih.
                        </p>

                        <button
                            type="button"
                            className="btn btn-outline-primary ui-radius-control"
                            onClick={resetFilters}
                        >
                            Tampilkan Semua
                        </button>
                    </div>
                </div>
            ) : (
                <CompactListTable
                    rows={filteredOrders}
                    caption="Daftar approval merchandise"
                    minWidth={950}
                    columns={[
                        'Kode',
                        'Kegiatan',
                        'Pemohon',
                        'Instansi',
                        'Tanggal Kegiatan',
                        'Status',
                        'Aksi',
                    ]}
                    renderCells={order => [
                        <span className="fw-semibold text-nowrap">
                            {order.order_code || `MER-${order.id}`}
                        </span>,

                        <CompactPrimary
                            title={
                                order.event_name ||
                                'Pengajuan Merchandise'
                            }
                        >
                            <div className="humas-compact-secondary">
                                Diajukan: {formatDateTime(
                                    order.submitted_at ||
                                    order.created_at
                                )}
                            </div>

                            <CompactNote label="Catatan admin">
                                {order.admin_note}
                            </CompactNote>
                        </CompactPrimary>,

                        order.user?.name || '-',

                        order.institution_name || '-',

                        <span className="text-nowrap">
                            {formatDate(order.activity_date)}
                        </span>,

                        <CompactStatus
                            status={order.status}
                            label={
                                getStatusConfig(order.status).label
                            }
                        />,

                        <Link
                            to={`/admin/orders/${order.id}`}
                            className="btn btn-sm btn-outline-primary"
                        >
                            <i className="bi bi-eye me-1" />
                            Detail
                        </Link>,
                    ]}
                />
            )}
        </div>
    );
}