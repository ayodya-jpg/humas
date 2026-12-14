import CompactListTable, { CompactStatus, CompactPrimary, CompactNote } from '../../components/CompactListTable';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import { showErrorAlert } from '../../utils/sweetAlert';

const STATUS_OPTIONS = [
    { value: 'all', label: 'Semua' },
    { value: 'pending', label: 'Menunggu' },
    { value: 'approved', label: 'Disetujui' },
    { value: 'borrowed', label: 'Dipinjam' },
    { value: 'returned', label: 'Dikembalikan' },
    { value: 'completed', label: 'Selesai' },
    { value: 'revision', label: 'Revisi' },
    { value: 'rejected', label: 'Ditolak' },
];

const extractRows = (response) => {
    const data = response?.data?.data;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    return [];
};

const dateLabel = (value) => {
    if (!value) return '-';
    const text = String(value).slice(0, 10);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(text)
        ? new Date(`${text}T12:00:00`)
        : new Date(value);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric',
    });
};

export default function BorrowingApprovalPage() {
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState('all');
    const [search, setSearch] = useState('');

    const loadRequests = useCallback(async () => {
        try {
            setLoading(true);
            const response = await api.get('/borrow-requests');
            setRequests(extractRows(response));
        } catch (error) {
            await showErrorAlert(
                'Gagal Memuat Pengajuan',
                error?.response?.data?.message || 'Tidak dapat memuat pengajuan SEKPiM.'
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadRequests();
    }, [loadRequests]);

    const counts = useMemo(() => {
        const result = { all: requests.length };
        STATUS_OPTIONS.forEach(({ value }) => {
            if (value !== 'all') {
                result[value] = requests.filter((item) => item.status === value).length;
            }
        });
        return result;
    }, [requests]);

    const filteredRequests = useMemo(() => {
        const term = search.trim().toLowerCase();
        return requests.filter((request) => {
            if (status !== 'all' && request.status !== status) return false;
            if (!term) return true;
            return [
                request.borrow_code,
                request.purpose,
                request.pic_name,
                request.unit_name,
                request.user?.name,
                ...(request.items || []).map((item) => item.product?.name),
            ].filter(Boolean).join(' ').toLowerCase().includes(term);
        });
    }, [requests, search, status]);

    return (
        <div className="container-fluid px-0">
            <div className="card border-0 shadow-sm ui-radius-card overflow-hidden mb-3">
                <div
                    className="card-body text-white p-4"
                    style={{ background: 'linear-gradient(115deg,#047857,#0f172a)' }}
                >
                    <span className="badge bg-white text-success rounded-pill mb-2">ADMIN SEKPiM</span>
                    <h2 className="fw-bold mb-1">Peminjaman &amp; Request Kop, Amplop & Map</h2>
                    <p className="mb-0 opacity-75 small">
                        Tinjau pengajuan, proses persetujuan, dan catat serah terima barang.
                    </p>
                    <div className="d-flex flex-wrap gap-2 mt-3">
                        <span className="badge bg-white bg-opacity-25 p-2">Total: {counts.all}</span>
                        <span className="badge bg-white bg-opacity-25 p-2">Menunggu: {counts.pending || 0}</span>
                        <span className="badge bg-white bg-opacity-25 p-2">Disetujui: {counts.approved || 0}</span>
                    </div>
                </div>
            </div>

            <div className="card border-0 shadow-sm ui-radius-card mb-3">
                <div className="card-body p-3 p-lg-4">
                    <div className="row g-3">
                        <div className="col-lg-4">
                            <label className="form-label fw-semibold small">Cari pengajuan</label>
                            <input
                                type="search" className="form-control"
                                placeholder="Kode, nama pemohon, unit, barang..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <div className="col-lg-8">
                            <label className="form-label fw-semibold small">Filter status</label>
                            <div className="d-flex flex-wrap gap-2">
                                <select
    className="form-select"
    aria-label="Filter status"
    value={status}
    onChange={event =>
        setStatus(event.target.value)
    }
>
    {STATUS_OPTIONS.map(item => (
        <option key={item.value} value={item.value}>
            {item.label} ({counts[item.value] || 0})
        </option>
    ))}
</select>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="text-center p-5"><span className="spinner-border text-success" /></div>
            ) : filteredRequests.length === 0 ? (
                <div className="card border-0 shadow-sm ui-radius-card p-5 text-center">
                    <i className="bi bi-inbox fs-1 text-muted" />
                    <h5 className="mt-3">Tidak ada pengajuan</h5>
                    <p className="text-muted mb-0">Coba gunakan pencarian atau status lainnya.</p>
                </div>
            ) : (
                <CompactListTable
                    rows={filteredRequests}
                    caption="Daftar approval Peminjaman & Request Kop, Amplop & Map"
                    minWidth={1100}
                    columns={[
                        'Kode',
                        'Keperluan',
                        'Jenis',
                        'Pemohon',
                        'Unit',
                        'Pengambilan',
                        'Pengembalian',
                        'Status',
                        'Aksi',
                    ]}
                    renderCells={request => [
                        <span className="fw-semibold text-nowrap">
                            {request.borrow_code || `BRW-${request.id}`}
                        </span>,

                        <CompactPrimary
                            title={
                                request.purpose ||
                                (request.request_type === 'asset_request' ? 'Request Kop, Amplop & Map' : 'Peminjaman Barang')
                            }
                        >
                            <CompactNote label="Catatan admin">
                                {request.admin_note}
                            </CompactNote>
                        </CompactPrimary>,

                        request.request_type === 'asset_request'
                            ? 'Request Kop, Amplop & Map'
                            : 'Peminjaman',

                        request.user?.name ||
                        request.pic_name ||
                        '-',

                        request.unit_name || 'Belum tercatat',

                        <span className="text-nowrap">
                            {dateLabel(request.borrow_date)}
                        </span>,

                        <span className="text-nowrap">
                            {request.request_type === 'asset_request'
                                ? '-'
                                : dateLabel(request.return_date)}
                        </span>,

                        <CompactStatus
                            status={request.status}
                            label={
                                STATUS_OPTIONS.find(
                                    item => item.value === request.status
                                )?.label
                            }
                        />,

                        <Link
                            className="btn btn-sm btn-outline-primary"
                            to={`/admin/borrow-requests/${request.id}`}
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
