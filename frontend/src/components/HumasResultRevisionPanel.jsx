import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';

import {
    showErrorAlert,
    showSuccessAlert,
    showConfirmAlert,
} from '../utils/sweetAlert';

const MAX_FILE = 5 * 1024 * 1024;

function getError(error) {
    return Object.values(
        error?.response?.data?.errors || {}
    ).flat().find(Boolean)
        || error?.response?.data?.message
        || error?.message
        || 'Permintaan gagal diproses.';
}

function dateTime(value) {
    if (!value) return '-';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? '-'
        : date.toLocaleString('id-ID', {
            timeZone: 'Asia/Jakarta',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }) + ' WIB';
}

function safeUrl(value) {
    try {
        const url = new URL(String(value || '').trim());

        return ['http:', 'https:'].includes(url.protocol)
            ? url.href
            : null;

    } catch {
        return null;
    }
}

function ResultLink({ value, children }) {
    const url = safeUrl(value);

    if (!url) return null;

    return (
        <a
            className="btn btn-sm btn-outline-primary"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
        >
            <i className="bi bi-box-arrow-up-right me-2" />
            {children}
        </a>
    );
}

export default function HumasResultRevisionPanel({
    requestId,
    mode = 'user',
    onChanged,
}) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);

    const [showForm, setShowForm] = useState(false);
    const [revisionNote, setRevisionNote] = useState('');

    const [resultLink, setResultLink] = useState('');
    const [resultNote, setResultNote] = useState('');
    const [resultFile, setResultFile] = useState(null);

    const endpoint =
        `/humas-service-requests/${requestId}/result-revisions`;

    const load = useCallback(async (signal) => {
        if (!requestId) return;

        setLoading(true);
        setError('');

        try {
            const response = await api.get(endpoint, {
                params: { page },
                signal,
            });

            if (!signal?.aborted) {
                setData(response?.data?.data || null);
            }

        } catch (err) {
            if (!signal?.aborted) {
                setError(getError(err));
                setData(null);
            }
        } finally {
            if (!signal?.aborted) {
                setLoading(false);
            }
        }
    }, [endpoint, page, requestId]);

    useEffect(() => {
        const controller = new AbortController();

        load(controller.signal);

        return () => controller.abort();
    }, [load]);

    const refresh = async () => {
        if (page !== 1) {
            setPage(1);
        } else {
            await load();
        }

        window.dispatchEvent(
            new Event('humas:notifications:refresh')
        );

        await onChanged?.();
    };

    const submitRevision = async (event) => {
        event.preventDefault();

        if (busy || !data?.can_request) return;

        if (!revisionNote.trim()) {
            await showErrorAlert(
                'Catatan Belum Lengkap',
                'Isi catatan revisi terlebih dahulu.'
            );
            return;
        }

        const confirm = await showConfirmAlert({
            title: 'Kirim Permintaan Revisi?',
            text: 'Catatan revisi akan dikirim kepada admin HUMAS.',
            confirmButtonText: 'Kirim',
            cancelButtonText: 'Batal',
            icon: 'question',
        });

        if (!confirm.isConfirmed) return;

        setBusy(true);

        try {
            const response = await api.post(endpoint, {
                revision_note: revisionNote.trim(),
            });

            setRevisionNote('');
            setShowForm(false);

            await refresh();

            await showSuccessAlert(
                'Revisi Dikirim',
                response.data.message
            );

        } catch (err) {
            await showErrorAlert('Gagal Mengirim Revisi', getError(err));
        } finally {
            setBusy(false);
        }
    };

    const resolveRevision = async (event, revisionId) => {
        event.preventDefault();

        if (busy || !data?.can_resolve) return;

        const link = safeUrl(resultLink);

        if (!link) {
            await showErrorAlert(
                'Link Tidak Valid',
                'Masukkan link hasil revisi yang valid.'
            );
            return;
        }

        if (resultFile && resultFile.size > MAX_FILE) {
            await showErrorAlert(
                'File Terlalu Besar',
                'Ukuran file maksimal 5 MB.'
            );
            return;
        }

        const confirm = await showConfirmAlert({
            title: 'Kirim Hasil Revisi?',
            text: 'Hasil pekerjaan terbaru akan dikirim kepada pemohon.',
            confirmButtonText: 'Kirim Hasil',
            cancelButtonText: 'Batal',
            icon: 'question',
        });

        if (!confirm.isConfirmed) return;

        const body = new FormData();

        body.append('result_link', link);
        body.append('result_note', resultNote.trim());

        if (resultFile) {
            body.append('result_file', resultFile);
        }

        setBusy(true);

        try {
            const response = await api.post(
                `${endpoint}/${revisionId}/resolve`,
                body
            );

            setResultLink('');
            setResultNote('');
            setResultFile(null);

            await refresh();

            await showSuccessAlert(
                'Hasil Revisi Terkirim',
                response.data.message
            );

        } catch (err) {
            await showErrorAlert(
                'Gagal Mengirim Hasil',
                getError(err)
            );
        } finally {
            setBusy(false);
        }
    };

    const download = async (row, version) => {
        if (busy) return;

        setBusy(true);

        let url;

        try {
            const response = await api.get(
                `${endpoint}/${row.id}/file/${version}`,
                { responseType: 'blob' }
            );

            url = URL.createObjectURL(response.data);

            const anchor = document.createElement('a');

            anchor.href = url;

            anchor.download =
                (version === 'previous'
                    ? row.previous_result_file_name
                    : row.result_file_name)
                || 'hasil-humas';

            document.body.appendChild(anchor);

            anchor.click();
            anchor.remove();

            const objectUrl = url;

            setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

        } catch (err) {
            if (url) URL.revokeObjectURL(url);

            await showErrorAlert(
                'Download Gagal',
                'File tidak dapat diunduh.'
            );

        } finally {
            setBusy(false);
        }
    };

    const pagination = data?.revisions;

    const rows = pagination?.data || [];

    return (
        <section className="card border ui-radius-card mb-4">
            <div className="card-body p-3 p-md-4">

                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                    <h5 className="mb-0 fw-semibold">
                        Revisi Hasil Pekerjaan
                    </h5>

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        disabled={loading || busy}
                        onClick={() => load()}
                    >
                        <i className="bi bi-arrow-clockwise me-1" />
                        Perbarui
                    </button>
                </div>

                {loading && (
                    <p className="small text-muted">
                        Memuat riwayat revisi...
                    </p>
                )}

                {error && (
                    <div className="alert alert-danger">
                        {error}
                    </div>
                )}

                {data?.pending && (
                    <div className="alert alert-warning">
                        Revisi hasil sedang diproses oleh HUMAS.
                    </div>
                )}

                {!loading &&
                    mode === 'user' &&
                    data?.can_request &&
                    !showForm && (
                    <button
                        type="button"
                        className="btn btn-outline-danger mb-3"
                        onClick={() => setShowForm(true)}
                        disabled={busy}
                    >
                        <i className="bi bi-pencil-square me-2" />
                        Minta Revisi Hasil
                    </button>
                )}

                {mode === 'user' &&
                    data?.can_request &&
                    showForm && (
                    <form
                        className="border ui-radius-panel p-3 mb-3"
                        onSubmit={submitRevision}
                    >
                        <label className="form-label">
                            Catatan Revisi *
                        </label>

                        <textarea
                            className="form-control mb-3"
                            rows={4}
                            maxLength={3000}
                            required
                            disabled={busy}
                            value={revisionNote}
                            placeholder="Jelaskan bagian hasil yang perlu diperbaiki..."
                            onChange={event =>
                                setRevisionNote(event.target.value)
                            }
                        />

                        <div className="d-flex justify-content-end gap-2">
                            <button
                                type="button"
                                className="btn btn-light"
                                disabled={busy}
                                onClick={() => setShowForm(false)}
                            >
                                Batal
                            </button>

                            <button
                                className="btn btn-danger"
                                type="submit"
                                disabled={busy}
                            >
                                {busy ? 'Memproses...' : 'Kirim Revisi'}
                            </button>
                        </div>
                    </form>
                )}

                {!loading && !error && rows.length === 0 && (
                    <p className="small text-muted mb-0">
                        Belum ada permintaan revisi hasil.
                    </p>
                )}

                {rows.map(row => (
                    <div
                        key={row.id}
                        className="border ui-radius-panel p-3 mb-3"
                    >
                        <div className="d-flex justify-content-between flex-wrap gap-2 mb-2">
                            <strong>Revisi ke-{row.revision_number}</strong>

                            <span className={`badge ${
                                row.resolved_at
                                    ? 'bg-success'
                                    : 'bg-warning text-dark'
                            }`}>
                                {row.resolved_at
                                    ? 'Hasil Revisi Terkirim'
                                    : 'Menunggu Perbaikan'}
                            </span>
                        </div>

                        <div className="small text-muted">
                            Pemohon: {row.requested_by_name || '-'}
                        </div>

                        <div className="small text-muted mb-3">
                            {dateTime(row.requested_at)}
                        </div>

                        <label className="form-label">
                            Catatan Revisi
                        </label>

                        <textarea
                            className="form-control mb-3"
                            rows={3}
                            readOnly
                            value={row.revision_note || ''}
                        />

                        <div className="d-flex flex-wrap gap-2 mb-3">
                            <ResultLink value={row.previous_result_link}>
                                Hasil Sebelumnya
                            </ResultLink>

                            {row.has_previous_file && (
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary"
                                    disabled={busy}
                                    onClick={() => download(row, 'previous')}
                                >
                                    Unduh File Sebelumnya
                                </button>
                            )}
                        </div>

                        {row.previous_result_note && (
                            <div className="small text-muted mb-3 text-break"
                                style={{ whiteSpace: 'pre-wrap' }}>
                                Catatan sebelumnya: {row.previous_result_note}
                            </div>
                        )}

                        {row.resolved_at && (
                            <div className="border-top pt-3">

                                <h6>Hasil Perbaikan</h6>

                                <div className="small text-muted mb-2">
                                    Oleh: {row.resolved_by_name || '-'}
                                    {' - '}
                                    {dateTime(row.resolved_at)}
                                </div>

                                <div className="d-flex flex-wrap gap-2 mb-2">
                                    <ResultLink value={row.result_link}>
                                        Buka Hasil Revisi
                                    </ResultLink>

                                    {row.has_result_file && (
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-secondary"
                                            disabled={busy}
                                            onClick={() => download(row, 'result')}
                                        >
                                            Unduh File Revisi
                                        </button>
                                    )}
                                </div>

                                {row.result_note && (
                                    <p className="small mb-0 text-break"
                                        style={{ whiteSpace: 'pre-wrap' }}>
                                        {row.result_note}
                                    </p>
                                )}
                            </div>
                        )}

                        {mode === 'admin' &&
                            !row.resolved_at &&
                            data?.can_resolve && (
                            <form
                                className="border-top pt-3"
                                onSubmit={event =>
                                    resolveRevision(event, row.id)
                                }
                            >
                                <h6 className="mb-3">
                                    Kirim Hasil Revisi
                                </h6>

                                <label className="form-label">
                                    Link Hasil *
                                </label>

                                <input
                                    type="url"
                                    className="form-control mb-3"
                                    required
                                    maxLength={2000}
                                    disabled={busy}
                                    value={resultLink}
                                    placeholder="https://..."
                                    onChange={event =>
                                        setResultLink(event.target.value)
                                    }
                                />

                                <label className="form-label">
                                    File Hasil (Opsional)
                                </label>

                                <input
                                    type="file"
                                    className="form-control"
                                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.zip"
                                    disabled={busy}
                                    onChange={event => {
                                        const file = event.target.files?.[0];

                                        if (file && file.size > MAX_FILE) {
                                            event.target.value = '';
                                            setResultFile(null);

                                            showErrorAlert(
                                                'File Terlalu Besar',
                                                'Maksimal 5 MB.'
                                            );
                                            return;
                                        }

                                        setResultFile(file || null);
                                    }}
                                />

                                <div className="form-text mb-3">
                                    Maksimal 5 MB.
                                </div>

                                <label className="form-label">
                                    Catatan Hasil Perbaikan
                                </label>

                                <textarea
                                    className="form-control mb-3"
                                    rows={3}
                                    maxLength={3000}
                                    disabled={busy}
                                    value={resultNote}
                                    onChange={event =>
                                        setResultNote(event.target.value)
                                    }
                                />

                                <button
                                    type="submit"
                                    className="btn btn-success"
                                    disabled={busy}
                                >
                                    <i className="bi bi-send me-2" />
                                    {busy ? 'Memproses...' : 'Kirim Hasil Revisi'}
                                </button>
                            </form>
                        )}
                    </div>
                ))}

                {(pagination?.last_page || 1) > 1 && (
                    <div className="d-flex justify-content-end align-items-center gap-2">
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            disabled={page <= 1 || loading || busy}
                            onClick={() => setPage(old => old - 1)}
                        >
                            Sebelumnya
                        </button>

                        <span className="small">
                            {page} / {pagination.last_page}
                        </span>

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            disabled={
                                page >= pagination.last_page
                                || loading
                                || busy
                            }
                            onClick={() => setPage(old => old + 1)}
                        >
                            Berikutnya
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
}