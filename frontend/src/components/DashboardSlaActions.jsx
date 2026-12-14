import {
    useEffect,
    useRef,
    useState,
} from 'react';

import api from '../api/axios';

const PAGE_SIZE = 25;

export default function DashboardSlaActions({
    filters,
    canExport,
    exporting,
    onExport,
}) {
    const dialog = useRef(null);
    const request = useRef(null);

    const [tables, setTables] = useState([]);
    const [active, setActive] = useState(0);
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const unavailable =
        !filters?.startDate ||
        !filters?.endDate ||
        filters.service === 'agenda';

    const table = tables[active];

    const rows = table?.rows || [];

    const maxPage = Math.max(
        1,
        Math.ceil(rows.length / PAGE_SIZE)
    );

    const visibleRows = rows.slice(
        (page - 1) * PAGE_SIZE,
        page * PAGE_SIZE
    );

    useEffect(() => {
        return () => {
            request.current?.abort();
        };
    }, []);

    const closeReport = () => {
        request.current?.abort();
        request.current = null;

        setTables([]);
        setError('');
        setLoading(false);
        setActive(0);
        setPage(1);
    };

    const openReport = async () => {
        if (unavailable || dialog.current?.open) {
            return;
        }

        request.current?.abort();

        const controller = new AbortController();

        request.current = controller;

        setLoading(true);
        setError('');
        setTables([]);
        setActive(0);
        setPage(1);

        dialog.current?.showModal();

        try {
            const response = await api.get(
                '/dashboard/sla',
                {
                    params: {
                        area: 'admin',
                        service: filters.service || 'all',
                        unit_filter: filters.unitFilter || 'all',
                        start_date: filters.startDate,
                        end_date: filters.endDate,
                    },

                    signal: controller.signal,
                    timeout: 120000,
                }
            );

            if (!controller.signal.aborted) {
                setTables(
                    Array.isArray(response.data?.data)
                        ? response.data.data
                        : []
                );
            }

        } catch (err) {

            if (!controller.signal.aborted) {
                setError(
                    err.response?.data?.message ||
                    'Laporan SLA gagal dimuat.'
                );
            }

        } finally {

            if (!controller.signal.aborted) {
                setLoading(false);
            }
        }
    };

    return (
        <>
            <button
                type="button"
                className="btn btn-outline-primary ui-radius-control"
                onClick={openReport}
                disabled={unavailable || exporting}
                title="Lihat SLA berdasarkan tanggal selesai"
            >
                <i className="bi bi-clock-history me-2" />
                Lihat SLA
            </button>

            {canExport && (
                <button
                    type="button"
                    className="btn btn-outline-success ui-radius-control"
                    disabled={unavailable || exporting}
                    onClick={() => onExport('sla')}
                    title="Export SLA berdasarkan tanggal selesai, bukan status pengajuan"
                >
                    <i className="bi bi-file-earmark-excel me-2" />
                    Export SLA
                </button>
            )}

            <dialog
                ref={dialog}
                onClose={closeReport}
                aria-labelledby="sla-report-title"
                className="border-0 ui-radius-modal shadow p-0"
                style={{
                    width: '94vw',
                    maxWidth: 1100,
                    maxHeight: '85vh',
                    overflow: 'auto',
                }}
            >
                <div className="p-3 p-md-4">
                    <div className="d-flex justify-content-between align-items-start gap-3 mb-3">
                        <div>
                            <h5
                                id="sla-report-title"
                                className="fw-bold mb-1"
                            >
                                Laporan SLA
                            </h5>

                            <div className="small text-muted">
                                {filters.startDate} s.d. {filters.endDate}
                                {' | WIB'}
                            </div>
                        </div>

                        <button
                            type="button"
                            className="btn-close"
                            aria-label="Tutup laporan"
                            onClick={() => dialog.current?.close()}
                        />
                    </div>

                    <div className="small text-muted mb-3">
                        Periode berdasarkan tanggal approval atau
                        pelayanan selesai. Filter status transaksi
                        tidak diterapkan pada laporan SLA. Satu hari kerja = 8 jam.
                        Kolom Melebihi SLA yang kosong berarti data belum cukup
                        untuk menilai kepatuhan. Ringkasan hanya menghitung
                        keterlambatan tahap yang masuk periode laporan.
                    </div>

                    {loading && (
                        <div className="text-center py-5">
                            <span className="spinner-border spinner-border-sm me-2" />
                            Memuat laporan...
                        </div>
                    )}

                    {error && (
                        <div className="alert alert-danger">
                            {error}
                        </div>
                    )}

                    {!loading && !error && table && (
                        <>
                            <div className="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-3">
                                <select
                                    className="form-select form-select-sm w-auto"
                                    aria-label="Jenis laporan SLA"
                                    value={active}
                                    onChange={(event) => {
                                        setActive(
                                            Number(event.target.value)
                                        );
                                        setPage(1);
                                    }}
                                >
                                    {tables.map((item, index) => (
                                        <option
                                            key={item.name}
                                            value={index}
                                        >
                                            {item.name}
                                        </option>
                                    ))}
                                </select>

                                <span className="small text-muted">
                                    {rows.length} data
                                </span>
                            </div>

                            <div
                                className="table-responsive border ui-radius-panel"
                                style={{ maxHeight: '52vh' }}
                            >
                                <table className="table table-sm table-hover align-middle mb-0">
                                    <thead className="table-light sticky-top">
                                        <tr>
                                            {table.headers.map((header) => (
                                                <th
                                                    key={header}
                                                    className="px-3 py-2 text-nowrap"
                                                >
                                                    {header}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {visibleRows.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={table.headers.length}
                                                    className="text-center text-muted py-4"
                                                >
                                                    Belum ada data pada periode ini.
                                                </td>
                                            </tr>
                                        ) : (
                                            visibleRows.map((row, index) => (
                                                <tr key={index}>
                                                    {row.map((value, column) => (
                                                        <td
                                                            key={column}
                                                            className="px-3 py-2 small"
                                                            style={{
                                                                minWidth: 110,
                                                                whiteSpace: 'pre-wrap',
                                                            }}
                                                        >
                                                            {value === null || value === ''
                                                                ? '-'
                                                                : String(value)}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <div className="d-flex justify-content-between align-items-center mt-3">
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary"
                                    disabled={page <= 1}
                                    onClick={() => setPage(page - 1)}
                                >
                                    Sebelumnya
                                </button>

                                <span className="small text-muted">
                                    {page} / {maxPage}
                                </span>

                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-secondary"
                                    disabled={page >= maxPage}
                                    onClick={() => setPage(page + 1)}
                                >
                                    Berikutnya
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </dialog>
        </>
    );
}