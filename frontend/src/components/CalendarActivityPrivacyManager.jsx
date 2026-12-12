import { useEffect, useState } from 'react';
import api from '../api/axios';

import {
    getStoredUser,
    hasPermission,
} from './ProtectedRoute';

import CalendarActivityPrivacyEditor from './CalendarActivityPrivacyEditor';

export default function CalendarActivityPrivacyManager({
    range,
    onSaved,
}) {
    const actor = getStoredUser();

    const allowed = [
        'schedule.manage',
        'schedule.content.manage',
        'approval.humas.process',
        'approval.merchandise.process',
        'approval.borrowing.process',
        'approval.directorate.process',
    ].some(permission => hasPermission(actor, permission));

    const [open, setOpen] = useState(false);
    const [rows, setRows] = useState(null);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState(null);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        if (
            !open ||
            !allowed ||
            !range?.start ||
            !range?.end
        ) {
            return undefined;
        }

        const controller = new AbortController();

        setError('');
        setRows(null);

        const timer = setTimeout(() => {
            api.get('/calendar/activity-privacy', {
                params: { ...range, page, search },
                signal: controller.signal,
            })
                .then(response => {
                    if (!controller.signal.aborted) {
                        setRows(response.data.data);
                    }
                })
                .catch(err => {
                    if (!controller.signal.aborted) {
                        setError(
                            err.response?.data?.message ||
                            'Daftar aktivitas belum dapat dimuat.'
                        );
                    }
                });
        }, 180);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [allowed, open, range, page, search, reload]);

    if (!allowed) return null;

    return (
        <>
            <button
                type="button"
                className="btn btn-outline-secondary btn-sm"
                disabled={!range}
                onClick={() => {
                    setOpen(true);
                    setPage(1);
                    setSelected(null);
                }}
            >
                Kelola Privasi
            </button>

            {open && (
                <div
                    className="modal d-block"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Kelola Privasi Aktivitas"
                    style={{
                        background: '#0008',
                        zIndex: 1075,
                    }}
                >
                    <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-lg">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title">
                                    Privasi Aktivitas Kalender
                                </h5>

                                <button
                                    type="button"
                                    className="btn-close"
                                    aria-label="Tutup"
                                    onClick={() => setOpen(false)}
                                />
                            </div>

                            <div className="modal-body">
                                <p className="small text-muted">
                                    Aktivitas sesuai rentang kalender,
                                    termasuk yang disembunyikan.
                                    Pilih satu aktivitas untuk
                                    mengubah privasinya.
                                </p>

                                <input
                                    className="form-control form-control-sm mb-3"
                                    aria-label="Cari aktivitas"
                                    placeholder="Cari kegiatan..."
                                    value={search}
                                    onChange={event => {
                                        setSearch(event.target.value);
                                        setPage(1);
                                        setSelected(null);
                                    }}
                                />

                                {error && (
                                    <div
                                        className="alert alert-warning py-2 small"
                                        role="alert"
                                    >
                                        {error}
                                    </div>
                                )}

                                {!rows && !error && (
                                    <p className="small text-muted">
                                        Memuat aktivitas...
                                    </p>
                                )}

                                {rows && (
                                    <>
                                        <div className="table-responsive">
                                            <table className="table table-sm align-middle">
                                                <thead>
                                                    <tr>
                                                        <th>Layanan</th>
                                                        <th>Kegiatan</th>
                                                        <th>Tanggal</th>
                                                        <th>Aksi</th>
                                                    </tr>
                                                </thead>

                                                <tbody>
                                                    {rows.items.map(row => (
                                                        <tr key={`${row.type}:${row.id}`}>
                                                            <td className="small">
                                                                {row.label}
                                                            </td>

                                                            <td className="small">
                                                                {row.title}

                                                                {row.public_mode === 'off' &&
                                                                    !row.private_enabled && (
                                                                        <span className="badge bg-secondary ms-1">
                                                                            Tersembunyi
                                                                        </span>
                                                                    )}
                                                            </td>

                                                            <td className="small text-nowrap">
                                                                {row.date || '-'}
                                                            </td>

                                                            <td>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-outline-secondary btn-sm"
                                                                    onClick={() => setSelected(row)}
                                                                >
                                                                    Privasi
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {!rows.items.length && (
                                            <p className="small text-muted">
                                                Tidak ada aktivitas pada rentang ini.
                                            </p>
                                        )}

                                        <div className="d-flex align-items-center justify-content-between small">
                                            <span>
                                                {rows.total} aktivitas
                                            </span>

                                            <div className="d-flex gap-2 align-items-center">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-light border"
                                                    disabled={page <= 1}
                                                    onClick={() => {
                                                        setPage(value => value - 1);
                                                        setSelected(null);
                                                    }}
                                                >
                                                    Sebelumnya
                                                </button>

                                                <span>
                                                    {page} / {rows.last_page}
                                                </span>

                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-light border"
                                                    disabled={page >= rows.last_page}
                                                    onClick={() => {
                                                        setPage(value => value + 1);
                                                        setSelected(null);
                                                    }}
                                                >
                                                    Berikutnya
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {selected && (
                                    <div className="mt-3">
                                        <h6 className="fw-bold">
                                            {selected.title}
                                        </h6>

                                        <CalendarActivityPrivacyEditor
                                            key={`${selected.type}:${selected.id}`}
                                            type={selected.type}
                                            id={selected.id}
                                            detailUrl={selected.detail_url}
                                            onSaved={async () => {
                                                setSelected(null);
                                                setReload(value => value + 1);
                                                await onSaved?.();
                                            }}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
