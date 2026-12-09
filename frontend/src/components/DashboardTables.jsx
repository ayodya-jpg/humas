import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';

import './DashboardTables.css';

const colors = [
    '#2563eb',
    '#16a34a',
    '#dc2626',
    '#9333ea',
    '#ea580c',
    '#0891b2',
    '#be185d',
    '#475569',
];

export function DashboardUnitRanking({ data }) {
    const [expanded, setExpanded] = useState(false);

    const units = useMemo(
        () => [...(data?.rows || [])]
            .filter(unit => unit.unit_id != null)
            .sort((a, b) =>
                Number(b.total || 0) - Number(a.total || 0) ||
                String(a.name).localeCompare(String(b.name))
            ),
        [data]
    );

    const rows = expanded ? units : units.slice(0, 5);

    return (
        <section className="card border-0 shadow-sm rounded-4 mb-4">
            <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center gap-3 mb-3 flex-wrap">
                    <h4 className="fw-bold mb-0">
                        Top 5 Unit Pengajuan
                    </h4>

                    {units.length > 5 && (
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-danger rounded-pill"
                            onClick={() => setExpanded(value => !value)}
                        >
                            {expanded
                                ? 'Tampilkan Top 5'
                                : 'Lihat Semua Unit'}
                        </button>
                    )}
                </div>

                <div className="dashboard-five-rows">
                    <table className="table table-hover align-middle mb-0">
                        <thead className="table-light">
                            <tr>
                                {[
                                    'Peringkat',
                                    'Unit',
                                    'Total',
                                    'Merchandise',
                                    'HUMAS',
                                    'Peminjaman',
                                    'Kop, Amplop & Map',
                                    'Jadwal Direktorat',
                                    'Disetujui',
                                    'Selesai',
                                ].map(label => (
                                    <th key={label}>{label}</th>
                                ))}
                            </tr>
                        </thead>

                        <tbody>
                            {rows.map((unit, index) => (
                                <tr key={unit.key}>
                                    <td>{index + 1}</td>

                                    <td
                                        title={unit.name}
                                        className="dashboard-cell-title"
                                    >
                                        {unit.name}
                                    </td>

                                    {[
                                        'total',
                                        'merchandise',
                                        'humas',
                                        'borrowing',
                                        'asset_request',
                                        'schedule_request',
                                        'approved',
                                        'completed',
                                    ].map(key => (
                                        <td
                                            key={key}
                                            className={
                                                key === 'total'
                                                    ? 'fw-bold'
                                                    : ''
                                            }
                                        >
                                            {unit[key] || 0}
                                        </td>
                                    ))}
                                </tr>
                            ))}

                            {!rows.length && (
                                <tr>
                                    <td
                                        colSpan={10}
                                        className="text-muted text-center"
                                    >
                                        Belum ada pengajuan pada filter ini.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {Number(data?.unmapped_requests || 0) > 0 && (
                    <p className="small text-muted mt-3 mb-0">
                        {data.unmapped_requests} pengajuan belum
                        terhubung dengan master unit.
                    </p>
                )}
            </div>
        </section>
    );
}

export function DashboardUnitTrend({ data }) {
    const [period, setPeriod] = useState('day');
    const [selection, setSelection] = useState(null);

    const units = data.units || [];

    const defaults = units
        .filter(unit => unit.unit_id != null)
        .slice(0, 5)
        .map(unit => unit.key);

    const keys = selection === null ? defaults : selection;

    const selected = units.filter(
        unit => keys.includes(unit.key)
    );

    const monthly = period === 'month' || !data.daily_available;

    const rows = monthly
        ? (data.monthly || [])
        : (data.daily || []);

    const toggle = key => {
        setSelection(
            keys.includes(key)
                ? keys.filter(value => value !== key)
                : [...keys, key]
        );
    };

    return (
        <section className="card border-0 shadow-sm rounded-4 mb-4">
            <div className="card-body p-4">
                <div className="d-flex align-items-center justify-content-between gap-3 mb-3 flex-wrap">
                    <h4 className="fw-bold mb-0">
                        Tren Pengajuan Berdasarkan Unit
                    </h4>

                    <div className="d-flex gap-2 flex-nowrap">
                        <select
                            className="form-select form-select-sm"
                            aria-label="Periode tren unit"
                            value={monthly ? 'month' : 'day'}
                            onChange={event => setPeriod(event.target.value)}
                        >
                            {data.daily_available && (
                                <option value="day">Harian</option>
                            )}
                            <option value="month">Bulanan</option>
                        </select>

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary text-nowrap"
                            onClick={() => setSelection(null)}
                        >
                            Top 5
                        </button>

                        <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary text-nowrap"
                            onClick={() => setSelection([])}
                        >
                            Kosongkan
                        </button>
                    </div>
                </div>

                <div
                    className="dashboard-unit-selector mb-3"
                    aria-label="Pilih unit pembanding"
                >
                    {units.map(unit => (
                        <label
                            key={unit.key}
                            className="d-inline-flex align-items-center gap-2 border rounded-3 px-3 py-2 small text-nowrap"
                        >
                            <input
                                type="checkbox"
                                className="form-check-input mt-0"
                                checked={keys.includes(unit.key)}
                                onChange={() => toggle(unit.key)}
                            />
                            {unit.name}
                        </label>
                    ))}
                </div>

                {selected.length ? (
                    <>
                        <div style={{ width: '100%', height: 300 }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart
                                    data={rows}
                                    margin={{
                                        top: 10,
                                        right: 15,
                                        left: 0,
                                        bottom: 10,
                                    }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" />

                                    <XAxis
                                        dataKey="label"
                                        tick={{ fontSize: 11 }}
                                        minTickGap={24}
                                    />

                                    <YAxis allowDecimals={false} />
                                    <Tooltip />

                                    {selected.map((unit, index) => (
                                        <Line
                                            key={unit.key}
                                            type="linear"
                                            dataKey={unit.data_key}
                                            name={unit.name}
                                            stroke={
                                                colors[index % colors.length]
                                            }
                                            strokeWidth={2.5}
                                            dot={rows.length <= 31}
                                            connectNulls={false}
                                        />
                                    ))}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>

                        <div className="table-responsive mt-3">
                            <table className="table table-bordered text-center mb-0">
                                <thead className="table-light">
                                    <tr>
                                        {selected.map((unit, index) => (
                                            <th
                                                key={unit.key}
                                                className="text-nowrap"
                                                style={{
                                                    color: colors[
                                                        index % colors.length
                                                    ],
                                                }}
                                            >
                                                {unit.name}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>

                                <tbody>
                                    <tr>
                                        {selected.map(unit => (
                                            <td
                                                key={unit.key}
                                                className="fw-bold"
                                            >
                                                {rows.reduce(
                                                    (total, row) =>
                                                        total + Number(
                                                            row[unit.data_key] || 0
                                                        ),
                                                    0
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </>
                ) : (
                    <p className="text-muted mb-0">
                        Pilih unit untuk menampilkan tren.
                    </p>
                )}

                {Number(data.excluded_requests || 0) > 0 && (
                    <p className="small text-muted mt-3 mb-0">
                        {data.excluded_requests} pengajuan memiliki
                        tanggal kosong atau berada di luar periode tren.
                    </p>
                )}
            </div>
        </section>
    );
}

export function DashboardLists({
    actions,
    recent,
    serviceConfig,
    statusLabel,
    formatDateTime,
}) {
    return (
        <>
            <section className="card border-0 shadow-sm rounded-4 mb-4">
                <div className="card-body p-4">
                    <h4 className="fw-bold mb-3">Akses Cepat</h4>

                    <div className="dashboard-five-rows">
                        <table className="table table-hover align-middle mb-0">
                            <thead className="table-light">
                                <tr>
                                    <th>Menu</th>
                                    <th>Keterangan</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>

                            <tbody>
                                {actions.map(action => (
                                    <tr key={action.path}>
                                        <td className="fw-semibold">
                                            {action.title}
                                        </td>
                                        <td>{action.description}</td>
                                        <td>
                                            <Link
                                                className="btn btn-sm btn-outline-danger"
                                                to={action.path}
                                            >
                                                Buka
                                            </Link>
                                        </td>
                                    </tr>
                                ))}

                                {!actions.length && (
                                    <tr>
                                        <td
                                            colSpan={3}
                                            className="text-muted text-center"
                                        >
                                            Belum ada menu sesuai hak akses akun.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>

            <section className="card border-0 shadow-sm rounded-4 mb-4">
                <div className="card-body p-4">
                    <h4 className="fw-bold mb-3">Aktivitas Terbaru</h4>

                    <div className="dashboard-five-rows">
                        <table className="table table-hover align-middle mb-0">
                            <thead className="table-light">
                                <tr>
                                    {[
                                        'Kode',
                                        'Layanan',
                                        'Kegiatan',
                                        'Pemohon',
                                        'Unit',
                                        'Status',
                                        'Dikirim',
                                        'Aksi',
                                    ].map(label => (
                                        <th key={label}>{label}</th>
                                    ))}
                                </tr>
                            </thead>

                            <tbody>
                                {recent.map(item => (
                                    <tr key={`${item.service}-${item.id}`}>
                                        <td>{item.code || '-'}</td>
                                        <td>
                                            {serviceConfig(item.service).label}
                                        </td>
                                        <td
                                            className="dashboard-cell-title"
                                            title={item.title}
                                        >
                                            {item.title || '-'}
                                        </td>
                                        <td>{item.requester || '-'}</td>
                                        <td>{item.unit || '-'}</td>
                                        <td>{statusLabel(item.status)}</td>
                                        <td>
                                            {formatDateTime(item.submitted_at)}
                                        </td>
                                        <td>
                                            {item.detail_path ? (
                                                <Link
                                                    className="btn btn-sm btn-outline-primary"
                                                    to={item.detail_path}
                                                >
                                                    Detail
                                                </Link>
                                            ) : (
                                                <span className="text-muted">
                                                    -
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}

                                {!recent.length && (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="text-muted text-center"
                                        >
                                            Belum ada aktivitas pada filter ini.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>
        </>
    );
}