// HUMAS_DESIGN_SYSTEM_V1
import { useId } from 'react';

export default function ServicePageHeader({
    title, description, loading = false, error = false,
    onRetry, rule, earliestDate, children,
}) {
    const id = useId();

    return <section className="ui-service-header" aria-labelledby={id}>
        <div>
            <h1 id={id} className="ui-service-header-title">{title}</h1>
            <p className="ui-service-header-description">{description}</p>
        </div>

        {(loading || error || rule || earliestDate || children) &&
            <div className="ui-service-header-rule" aria-live="polite">
                {loading ? (
                    <span className="text-secondary d-inline-flex align-items-center gap-2">
                        <span className="spinner-border spinner-border-sm" aria-hidden="true" />
                        Memuat aturan pengajuan...
                    </span>
                ) : error ? (
                    <div className="d-flex flex-wrap align-items-center gap-2">
                        <span className="text-danger">Aturan belum dapat dimuat.</span>
                        {onRetry && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onRetry}>Muat ulang</button>}
                    </div>
                ) : <>
                    {rule && <div><strong>{rule}</strong></div>}
                    {earliestDate && <div className="text-secondary">
                        Tanggal kegiatan paling awal <strong className="text-body">{earliestDate}</strong>
                    </div>}
                </>}
                {children}
            </div>
        }
    </section>;
}