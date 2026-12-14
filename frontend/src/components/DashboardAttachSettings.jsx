import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function DashboardAttachSettings() {
    const [url, setUrl] = useState('');
    const [version, setVersion] = useState(null);
    const [canManage, setCanManage] = useState(false);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const apply = data => {
        setUrl(data.url || '');
        setVersion(data.version);
        setCanManage(Boolean(data.can_manage));
    };

    useEffect(() => {
        const controller = new AbortController();

        api.get('/dashboard/attach-link', {
            signal: controller.signal,
        }).then(response => {
            if (!controller.signal.aborted) {
                apply(response.data.data);
            }
        }).catch(err => {
            if (!controller.signal.aborted) {
                setError(
                    err.response?.data?.message ||
                    'Link Attach gagal dimuat.'
                );
            }
        });

        return () => controller.abort();
    }, []);

    const reload = async () => {
        setBusy(true);
        setError('');
        setMessage('');

        try {
            const response = await api.get(
                '/dashboard/attach-link'
            );

            apply(response.data.data);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Link Attach gagal dimuat.'
            );
        } finally {
            setBusy(false);
        }
    };

    const save = async event => {
        event.preventDefault();

        setBusy(true);
        setError('');
        setMessage('');

        try {
            const response = await api.put(
                '/humas-settings/dashboard-attach',
                {
                    url: url.trim() || null,
                    version,
                }
            );

            apply(response.data.data);

            setMessage(
                'Link Attach berhasil disimpan. Berlaku untuk seluruh pengguna Dashboard.'
            );
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Link Attach gagal disimpan.'
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="card border-0 shadow-sm ui-radius-card mb-4">
            <div className="card-body p-4">
                <h4 className="fw-bold mb-2">
                    <i
                        className="bi bi-paperclip me-2"
                        aria-hidden="true"
                    />
                    Link Attach Dashboard
                </h4>

                <p className="small text-muted">
                    Tombol Attach tampil pada banner Dashboard
                    seluruh akun yang sudah login. Link dibuka
                    di tab baru. Kosongkan link untuk menonaktifkan
                    tombol.
                </p>

                {error && (
                    <div className="alert alert-danger" role="alert">
                        {error}
                    </div>
                )}

                {message && (
                    <div className="alert alert-success" role="status">
                        {message}
                    </div>
                )}

                <form onSubmit={save}>
                    <label
                        htmlFor="dashboard-attach-url"
                        className="form-label fw-semibold"
                    >
                        Link Attach
                    </label>

                    <input
                        id="dashboard-attach-url"
                        className="form-control"
                        type="url"
                        maxLength={2048}
                        placeholder="https://..."
                        value={url}
                        disabled={
                            !canManage ||
                            busy ||
                            version === null
                        }
                        onChange={event => setUrl(event.target.value)}
                    />

                    <div className="d-flex justify-content-end gap-2 mt-3">
                        <button
                            type="button"
                            className="btn btn-outline-secondary ui-radius-control"
                            disabled={busy}
                            onClick={reload}
                        >
                            Muat Ulang
                        </button>

                        {canManage && (
                            <button
                                type="submit"
                                className="btn btn-danger ui-radius-control"
                                disabled={busy || version === null}
                            >
                                {busy
                                    ? 'Menyimpan...'
                                    : 'Simpan Link Attach'}
                            </button>
                        )}
                    </div>

                    {!canManage && version !== null && (
                        <p className="small text-muted mb-0 mt-2">
                            Perubahan link memerlukan izin
                            pengelolaan layanan.
                        </p>
                    )}
                </form>
            </div>
        </section>
    );
}