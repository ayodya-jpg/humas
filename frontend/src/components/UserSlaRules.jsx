import { useEffect, useState } from 'react';
import api from '../api/axios';

function duration(value) {
    if (value === null || value === undefined) {
        return 'Belum ditetapkan';
    }

    const seconds = Math.max(0, Math.round(Number(value)));

    const parts = [
        [Math.floor(seconds / 28800), 'hari kerja'],
        [Math.floor((seconds % 28800) / 3600), 'jam'],
        [Math.floor((seconds % 3600) / 60), 'menit'],
        [seconds % 60, 'detik'],
    ]
        .filter(([number]) => number > 0)
        .map(([number, label]) => `${number} ${label}`);

    return parts.join(' ') || '0 detik';
}

export default function UserSlaRules() {
    const [rows, setRows] = useState([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        setLoading(true);
        setError('');

        api.get('/sla/rules', { signal: controller.signal })
            .then(response => {
                if (!controller.signal.aborted) {
                    setRows(response.data?.data?.services || []);
                }
            })
            .catch(err => {
                if (!controller.signal.aborted) {
                    setError(
                        err.response?.data?.message ||
                        'Ketentuan SLA belum dapat dimuat.'
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [revision]);

    return (
        <section className="card border-0 shadow-sm ui-radius-card mb-4">
            <div className="card-body p-4">
                <h4 className="fw-bold mb-2">
                    Ketentuan SLA Layanan
                </h4>

                <p className="small text-muted">
                    Jam kerja Senin–Jumat, 08.00–16.00 WIB.
                    Satu hari kerja = 8 jam.
                    Hari libur yang telah dikonfigurasi tidak dihitung.
                    Target berikut berlaku untuk pengajuan baru.
                </p>

                <p className="small text-muted">
                    SLA Approval dihitung sejak pengajuan final atau
                    pengajuan ulang terakhir hingga disetujui.
                    Waktu pemohon melakukan revisi tidak dihitung.
                </p>

                {loading && (
                    <p className="text-muted mb-0">
                        Memuat ketentuan...
                    </p>
                )}

                {error && (
                    <div className="alert alert-warning mb-0">
                        {error}

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary ms-2"
                            onClick={() => setRevision(value => value + 1)}
                        >
                            Coba Lagi
                        </button>
                    </div>
                )}

                {!loading && !error && (
                    <div className="table-responsive">
                        <table className="table align-middle mb-0">
                            <thead>
                                <tr>
                                    <th>Layanan</th>
                                    <th>Target Approval</th>
                                    <th>Target Pelayanan</th>
                                    <th>Ketentuan Pelayanan</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows.map(row => (
                                    <tr key={row.service}>
                                        <td>{row.label}</td>
                                        <td>
                                            {duration(row.approval_seconds)}
                                        </td>
                                        <td>
                                            {row.service_applicable
                                                ? duration(row.service_seconds)
                                                : '-'}
                                        </td>
                                        <td className="small">
                                            {row.service_rule}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </section>
    );
}
