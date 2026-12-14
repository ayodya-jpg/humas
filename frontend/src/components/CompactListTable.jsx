import { Fragment, useState } from 'react';
import './CompactListTable.css';

const STATUS_CONFIG = {
    active: ['Aktif', 'success'],
    inactive: ['Nonaktif', 'secondary'],

    pending: ['Menunggu', 'warning'],
    processing: ['Sedang Diproses', 'primary'],
    revision: ['Perlu Revisi', 'info'],
    approved: ['Disetujui', 'success'],
    rejected: ['Ditolak', 'danger'],
    completed: ['Selesai', 'success'],
    result_revision: ['Revisi Hasil', 'warning'],

    borrowed: ['Sedang Dipinjam', 'primary'],
    returned: ['Dikembalikan', 'success'],

    created: ['Ditambahkan', 'success'],
    updated: ['Diperbarui', 'primary'],
    deleted: ['Dihapus', 'danger'],
};

export function CompactStatus({ status, label }) {
    const key = String(status || '').toLowerCase();

    const config = STATUS_CONFIG[key] || [
        status || '-',
        'secondary',
    ];

    return (
        <span
            className={`humas-compact-status text-${config[1]}-emphasis`}
        >
            {label || config[0]}
        </span>
    );
}

export function CompactPrimary({
    title,
    subtitle,
    children,
}) {
    return (
        <div className="humas-compact-primary">
            <div className="fw-semibold text-break">
                {title || '-'}
            </div>

            {subtitle && (
                <div className="humas-compact-secondary text-break">
                    {subtitle}
                </div>
            )}

            {children}
        </div>
    );
}

export function CompactNote({
    children,
    label = 'Catatan',
}) {
    if (!children) {
        return null;
    }

    return (
        <details className="humas-compact-note">
            <summary>{label}</summary>

            <div className="humas-compact-note-content">
                {children}
            </div>
        </details>
    );
}

export default function CompactListTable({
    rows = [],
    columns = [],
    renderCells,
    renderDetails,
    keyFor = item => item.id,
    offset = 0,
    minWidth = 800,
    caption = 'Daftar data',
    emptyMessage = 'Tidak ada data ditemukan.',
    standalone = true,
}) {
    const [expandedKey, setExpandedKey] = useState(null);

    const columnCount =
        columns.length +
        1 +
        (renderDetails ? 1 : 0);

    const content = (
        <div className="table-responsive humas-compact-table-wrapper">
            <table
                className="table table-hover align-middle mb-0 humas-compact-table"
                style={{ minWidth }}
            >
                <caption className="visually-hidden">
                    {caption}
                </caption>

                <thead className="table-light">
                    <tr>
                        <th
                            scope="col"
                            className="humas-compact-number"
                        >
                            No.
                        </th>

                        {columns.map((column, index) => (
                            <th
                                key={index}
                                scope="col"
                            >
                                {column}
                            </th>
                        ))}

                        {renderDetails && (
                            <th scope="col">Aksi</th>
                        )}
                    </tr>
                </thead>

                <tbody>
                    {rows.length === 0 && (
                        <tr>
                            <td
                                colSpan={columnCount}
                                className="text-center text-muted py-4"
                            >
                                {emptyMessage}
                            </td>
                        </tr>
                    )}

                    {rows.map((item, index) => {
                        const rowKey = keyFor(item);

                        const expanded =
                            expandedKey === rowKey;

                        const cells = renderCells(
                            item,
                            index
                        );

                        return (
                            <Fragment key={rowKey}>
                                <tr>
                                    <td className="humas-compact-number">
                                        {offset + index + 1}
                                    </td>

                                    {cells.map((cell, cellIndex) => (
                                        <td key={cellIndex}>
                                            {cell}
                                        </td>
                                    ))}

                                    {renderDetails && (
                                        <td>
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-primary text-nowrap"
                                                aria-expanded={expanded}
                                                onClick={() =>
                                                    setExpandedKey(
                                                        expanded
                                                            ? null
                                                            : rowKey
                                                    )
                                                }
                                            >
                                                <i className={`bi ${
                                                    expanded
                                                        ? 'bi-chevron-up'
                                                        : 'bi-eye'
                                                } me-1`} />

                                                {expanded
                                                    ? 'Tutup'
                                                    : 'Detail'}
                                            </button>
                                        </td>
                                    )}
                                </tr>

                                {renderDetails && expanded && (
                                    <tr className="humas-compact-expanded">
                                        <td colSpan={columnCount}>
                                            <div className="humas-compact-detail">
                                                {renderDetails(item)}
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </Fragment>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );

    if (!standalone) {
        return content;
    }

    return (
        <div className="card border ui-radius-card shadow-sm">
            <div className="card-body p-3">
                {content}
            </div>
        </div>
    );
}