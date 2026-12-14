import { useEffect, useState } from 'react';
import api from '../api/axios';

function safeLink(value) {
    try {
        const url = new URL(value);

        return (
            ['http:', 'https:'].includes(url.protocol) &&
            !url.username &&
            !url.password
        ) ? url.href : null;
    } catch {
        return null;
    }
}

export default function DashboardAttachLink() {
    const [url, setUrl] = useState(null);

    const [status, setStatus] = useState(
        'Memuat link Aturan...'
    );

    useEffect(() => {
        const controller = new AbortController();

        api.get('/dashboard/attach-link', {
            signal: controller.signal,
        }).then(response => {
            if (controller.signal.aborted) return;

            const link = safeLink(
                response.data?.data?.url
            );

            setUrl(link);

            setStatus(
                link
                    ? 'Buka Aturan di tab baru'
                    : 'Link Aturan belum diatur'
            );
        }).catch(() => {
            if (!controller.signal.aborted) {
                setStatus('Link Aturan belum dapat dimuat');
            }
        });

        return () => controller.abort();
    }, []);

    const content = (
        <>
            <i className="bi bi-paperclip" aria-hidden="true" />
            <span>Aturan</span>
        </>
    );

    const className =
        'btn btn-light text-danger ui-radius-control px-4 py-2 ' +
        'd-inline-flex align-items-center gap-2 fw-bold ' +
        'shadow-sm text-nowrap flex-shrink-0';

    return url ? (
        <a
            className={className}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title={status}
            aria-label={status}
        >
            {content}
        </a>
    ) : (
        <button
            type="button"
            className={className}
            disabled
            title={status}
            aria-label={status}
        >
            {content}
        </button>
    );
}