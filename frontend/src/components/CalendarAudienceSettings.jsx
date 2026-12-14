import { useEffect, useState } from 'react';
import api from '../api/axios';

function Choices({
    value,
    options,
    disabled,
    onChange,
    label,
}) {
    return (
        <div
            className="btn-group btn-group-sm"
            role="group"
            aria-label={label}
        >
            {options.map(([key, text]) => (
                <button
                    key={String(key)}
                    type="button"
                    className={`btn ${
                        value === key
                            ? 'btn-danger'
                            : 'btn-outline-secondary'
                    }`}
                    style={{
                        fontSize: '.78rem',
                        padding: '.25rem .5rem',
                        whiteSpace: 'nowrap',
                    }}
                    aria-pressed={value === key}
                    disabled={disabled}
                    onClick={() => onChange(key)}
                >
                    {text}
                </button>
            ))}
        </div>
    );
}

export default function CalendarAudienceSettings({ canManage }) {
    const [data, setData] = useState(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        if (!canManage) return undefined;

        const controller = new AbortController();

        setError('');
        setMessage('');

        api.get('/calendar/audience-settings', {
            signal: controller.signal,
        })
            .then(response => {
                if (!controller.signal.aborted) {
                    setData(response.data.data);
                }
            })
            .catch(err => {
                if (!controller.signal.aborted) {
                    setError(
                        err.response?.data?.message ||
                        'Pengaturan kalender belum dapat dimuat.'
                    );
                }
            });

        return () => controller.abort();
    }, [canManage, retry]);

    if (!canManage) return null;

    const change = (service, field, value) => {
        setMessage('');

        setData(old => ({
            ...old,
            services: old.services.map(row =>
                row.service === service
                    ? { ...row, [field]: value }
                    : row
            ),
        }));
    };

    const save = async () => {
        setSaving(true);
        setError('');
        setMessage('');

        try {
            const response = await api.put(
                '/calendar/audience-settings',
                {
                    version: data.version,
                    services: data.services.map(({
                        service,
                        public_mode,
                        private_enabled,
                    }) => ({
                        service,
                        public_mode,
                        private_enabled,
                    })),
                }
            );

            setData(response.data.data);
            setMessage('Pengaturan kalender berhasil disimpan.');
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Pengaturan belum tersimpan.'
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="card border-0 shadow-sm ui-radius-card mb-4">
            <div className="card-body p-3 p-md-4">
                <h5 className="fw-bold mb-2">
                    Pengaturan Kalender
                </h5>

                <p className="small text-muted mb-3">
                    Publik: Aktif Semua termasuk halaman login;
                    Aktif Login khusus pengguna masuk.
                    Privat memberi akses sesuai permission layanan.
                    Keduanya nonaktif berarti tidak tampil di kalender.
                </p>

                <p className="small text-muted">
                    Agenda yang ditandai Privat tetap mengikuti akses
                    privat. Calendar of Content tetap memakai permission
                    khususnya.
                </p>

                {error && (
                    <div
                        role="alert"
                        className="alert alert-warning py-2 small"
                    >
                        {error}

                        <button
                            type="button"
                            disabled={saving}
                            className="btn btn-sm btn-link"
                            onClick={() => setRetry(value => value + 1)}
                        >
                            Muat Ulang
                        </button>
                    </div>
                )}

                {message && (
                    <div
                        role="status"
                        className="alert alert-success py-2 small"
                    >
                        {message}
                    </div>
                )}

                {!data && !error && (
                    <p className="small text-muted mb-0">
                        Memuat pengaturan...
                    </p>
                )}

                {data && (
                    <>
                        <div className="table-responsive">
                            <table className="table table-sm align-middle mb-3">
                                <thead>
                                    <tr>
                                        <th>Layanan</th>
                                        <th>Publik</th>
                                        <th>Privat</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {data.services.map(row => (
                                        <tr key={row.service}>
                                            <td className="small">
                                                {row.label}
                                            </td>

                                            <td>
                                                <Choices
                                                    label={`Publik ${row.label}`}
                                                    value={row.public_mode}
                                                    disabled={saving}
                                                    options={[
                                                        ['all', 'Aktif Semua'],
                                                        ['login', 'Aktif Login'],
                                                        ['off', 'Nonaktif'],
                                                    ]}
                                                    onChange={value =>
                                                        change(
                                                            row.service,
                                                            'public_mode',
                                                            value
                                                        )
                                                    }
                                                />
                                            </td>

                                            <td>
                                                <Choices
                                                    label={`Privat ${row.label}`}
                                                    value={row.private_enabled}
                                                    disabled={saving}
                                                    options={[
                                                        [true, 'Aktif'],
                                                        [false, 'Nonaktif'],
                                                    ]}
                                                    onChange={value =>
                                                        change(
                                                            row.service,
                                                            'private_enabled',
                                                            value
                                                        )
                                                    }
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={saving}
                            onClick={save}
                        >
                            {saving
                                ? 'Menyimpan...'
                                : 'Simpan Pengaturan'}
                        </button>
                    </>
                )}
            </div>
        </section>
    );
}
