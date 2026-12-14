import { useRef, useState } from 'react';
import api from '../api/axios';

export default function SlaTargetSettings() {
    const dialog = useRef(null);

    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [loaded, setLoaded] = useState(false);

    const open = async () => {
        setError('');
        setLoaded(false);
        setBusy(true);
        dialog.current.showModal();

        try {
            const response = await api.get('/sla/settings');

            setRows(response.data.data.map(row => ({
                ...row,
                approval_days: row.approval_days ?? '',
                service_days: row.service_days ?? '',
            })));

            setLoaded(true);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Pengaturan SLA gagal dimuat.'
            );
        } finally {
            setBusy(false);
        }
    };

    const change = (index, key, value) => {
        setRows(current => current.map(
            (row, i) => i === index
                ? { ...row, [key]: value }
                : row
        ));
    };

    const save = async event => {
        event.preventDefault();
        setBusy(true);
        setError('');

        try {
            await api.put('/sla/settings', {
                policies: rows.map(row => ({
                    service: row.service,
                    version: row.version,

                    approval_days: row.approval_days === ''
                        ? null
                        : Number(row.approval_days),

                    service_days: row.service_days === ''
                        ? null
                        : Number(row.service_days),
                })),
            });

            dialog.current.close();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                'Pengaturan SLA gagal disimpan.'
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <button
                type="button"
                className="btn btn-outline-dark ui-radius-control"
                onClick={open}
            >
                Pengaturan SLA
            </button>

            <dialog
                ref={dialog}
                className="border-0 ui-radius-modal shadow p-4"
                style={{ width: 'min(850px, 94vw)' }}
                onCancel={event => {
                    if (busy) event.preventDefault();
                }}
            >
                <form onSubmit={save}>
                    <div className="d-flex justify-content-between align-items-center gap-3 mb-3">
                        <h4 className="mb-0 fw-bold">Target SLA</h4>

                        <button
                            type="button"
                            className="btn-close"
                            aria-label="Tutup"
                            disabled={busy}
                            onClick={() => dialog.current.close()}
                        />
                    </div>

                    <p className="small text-muted">
                        Satu hari kerja = 8 jam, Senin–Jumat pukul
                        08.00–16.00 WIB. Target berlaku untuk tiket baru.
                        Kosongkan jika belum ditetapkan. Riwayat tiket
                        lama tetap memakai target semula.
                    </p>

                    {error && (
                        <div className="alert alert-danger" role="alert">
                            {error}
                        </div>
                    )}

                    {busy && !loaded && (
                        <p>Memuat pengaturan...</p>
                    )}

                    {loaded && (
                        <div className="table-responsive">
                            <table className="table align-middle">
                                <thead>
                                    <tr>
                                        <th>Layanan</th>
                                        <th>Approval (hari kerja)</th>
                                        <th>Pelayanan (hari kerja)</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {rows.map((row, index) => (
                                        <tr key={row.service}>
                                            <td>{row.label}</td>

                                            <td>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max="3650"
                                                    step="any"
                                                    className="form-control"
                                                    aria-label={`SLA Approval ${row.label}`}
                                                    placeholder="Belum diatur"
                                                    value={row.approval_days}
                                                    disabled={busy}
                                                    onChange={event => change(
                                                        index,
                                                        'approval_days',
                                                        event.target.value
                                                    )}
                                                />
                                            </td>

                                            <td>
                                                {row.service === 'schedule_request'
                                                    ? '-'
                                                    : (
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="3650"
                                                            step="any"
                                                            className="form-control"
                                                            aria-label={`SLA Pelayanan ${row.label}`}
                                                            placeholder="Belum diatur"
                                                            value={row.service_days}
                                                            disabled={busy}
                                                            onChange={event => change(
                                                                index,
                                                                'service_days',
                                                                event.target.value
                                                            )}
                                                        />
                                                    )
                                                }
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="d-flex justify-content-end gap-2 mt-3">
                        <button
                            type="button"
                            className="btn btn-light"
                            disabled={busy}
                            onClick={() => dialog.current.close()}
                        >
                            Tutup
                        </button>

                        <button
                            type="submit"
                            className="btn btn-danger"
                            disabled={busy || !loaded}
                        >
                            {busy ? 'Menyimpan...' : 'Simpan Target SLA'}
                        </button>
                    </div>
                </form>
            </dialog>
        </>
    );
}