import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';

export const privacyStyle = `
.cap-controls{display:flex;gap:24px;align-items:flex-start}
.cap-control{flex:1;min-width:0}
.cap-label{font-size:13px;font-weight:700;margin-bottom:6px}
.cap-line{display:flex;align-items:center;gap:9px;min-height:26px;flex-wrap:wrap}
.cap-status{font-size:12px}
.cap-help{font-size:11px;color:#6b7280;line-height:1.4;margin-top:5px;max-width:28ch}
.cap-range{appearance:none;-webkit-appearance:none;width:82px;height:24px;border-radius: var(--ui-radius-pill);background:var(--ui-action-color);padding:3px;cursor:pointer;margin:0;flex-shrink:0}
.cap-range::-webkit-slider-runnable-track{height:18px;background:transparent;border:0}
.cap-range::-moz-range-track{height:18px;background:transparent;border:0}
.cap-range::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:18px;height:18px;background:#fff;border-radius:50%;box-shadow:0 1px 3px #0003}
.cap-range::-moz-range-thumb{width:18px;height:18px;border:0;background:#fff;border-radius:50%;box-shadow:0 1px 3px #0003}
.cap-range:disabled{opacity:.5;cursor:default}
.cap-switch{appearance:none;-webkit-appearance:none;position:relative;width:42px;height:24px;border-radius: var(--ui-radius-pill);background:#d1d5db;margin:0;cursor:pointer;flex-shrink:0}
.cap-switch::before{content:'';position:absolute;width:18px;height:18px;border-radius:50%;background:#fff;top:3px;left:3px;box-shadow:0 1px 3px #0003;transition:transform .15s}
.cap-switch:checked{background:var(--ui-action-color)}
.cap-switch:checked::before{transform:translateX(18px)}
.cap-range:focus-visible,.cap-switch:focus-visible{outline:2px solid var(--ui-action-color);outline-offset:3px}
`;

const modes = ['off', 'login', 'all'];

const labels = {
    off: 'Nonaktif',
    login: 'Aktif Login',
    all: 'Aktif Semua',
};

const errorMessage = error =>
    Object.values(error.response?.data?.errors || {}).flat()[0] ||
    error.response?.data?.message ||
    'Privasi belum dapat disimpan.';

export default function CalendarActivityPrivacyEditor({
    type,
    id,
    detailUrl,
    onSaved,
}) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!type || !id) return undefined;

        const controller = new AbortController();

        setData(null);
        setError('');

        api.get(`/calendar/activity-privacy/${type}/${id}`, {
            signal: controller.signal,
        })
            .then(response => {
                if (!controller.signal.aborted) {
                    setData(response.data.data);
                }
            })
            .catch(err => {
                if (!controller.signal.aborted) {
                    setError(errorMessage(err));
                }
            });

        return () => controller.abort();
    }, [type, id, retry]);

    if (!type || !id) return null;

    const save = async () => {
        setBusy(true);
        setError('');

        try {
            const response = await api.put(
                `/calendar/activity-privacy/${type}/${id}`,
                {
                    public_mode: data.public_mode,
                    private_enabled: data.private_enabled,
                    version: data.version,
                }
            );

            setData(response.data.data);
            await onSaved?.();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div
            className="border-top pt-3 mt-3"
            onKeyDown={event => {
                if (
                    event.key === 'Enter' &&
                    event.target.tagName === 'INPUT'
                ) {
                    event.preventDefault();
                }
            }}
        >
            <style>{privacyStyle}</style>

            <h6 className="fw-bold mb-3">
                Privasi Aktivitas
            </h6>

            {error && (
                <div
                    className="alert alert-warning py-2 small"
                    role="alert"
                >
                    {error}

                    <button
                        type="button"
                        className="btn btn-link btn-sm"
                        disabled={busy}
                        onClick={() => setRetry(value => value + 1)}
                    >
                        Muat Ulang
                    </button>
                </div>
            )}

            {!data && !error && (
                <p className="small text-muted">
                    Memuat privasi...
                </p>
            )}

            {data && (
                <>
                    <div className="cap-controls">
                        <div className="cap-control">
                            <div className="cap-label">
                                Publik
                            </div>

                            <div className="cap-line">
                                <input
                                    className="cap-range"
                                    aria-label="Visibilitas publik"
                                    aria-valuetext={
                                        labels[data.public_mode]
                                    }
                                    type="range"
                                    min="0"
                                    max="2"
                                    step="1"
                                    value={modes.indexOf(
                                        data.public_mode
                                    )}
                                    disabled={
                                        busy ||
                                        type === 'content'
                                    }
                                    onChange={event =>
                                        setData(old => ({
                                            ...old,
                                            public_mode: modes[
                                                Number(event.target.value)
                                            ],
                                        }))
                                    }
                                />

                                <span className="cap-status">
                                    {labels[data.public_mode]}
                                </span>
                            </div>

                            <div className="cap-help">
                                {type === 'content'
                                    ? 'Calendar of Content memakai izin khusus.'
                                    : 'Atur siapa yang dapat melihat aktivitas.'}
                            </div>
                        </div>

                        <div className="cap-control">
                            <div className="cap-label">
                                Privat
                            </div>

                            <div className="cap-line">
                                <input
                                    className="cap-switch"
                                    type="checkbox"
                                    role="switch"
                                    aria-label="Akses privat"
                                    checked={data.private_enabled}
                                    disabled={busy}
                                    onChange={event =>
                                        setData(old => ({
                                            ...old,
                                            private_enabled:
                                                event.target.checked,
                                        }))
                                    }
                                />

                                <span className="cap-status">
                                    {data.private_enabled
                                        ? 'Aktif'
                                        : 'Nonaktif'}
                                </span>
                            </div>

                            <div className="cap-help">
                                Khusus pemilik akses layanan.
                            </div>
                        </div>
                    </div>

                    <div className="d-flex justify-content-end gap-2 mt-3">
                        {(detailUrl || data.detail_url) && (
                            <Link
                                className="btn btn-outline-secondary btn-sm"
                                to={detailUrl || data.detail_url}
                            >
                                Buka Detail
                            </Link>
                        )}

                        <button
                            type="button"
                            className="btn btn-sm text-white"
                            style={{ background: 'var(--ui-action-color)' }}
                            disabled={busy}
                            onClick={save}
                        >
                            {busy
                                ? 'Menyimpan...'
                                : 'Simpan Privasi'}
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
