import Swal from 'sweetalert2';

export const SLA_CANCELLED =
    'Tindakan dibatalkan. Tidak ada perubahan tersimpan.';

let queue = Promise.resolve();

export function confirmLateSla(api, error) {
    const run = async () => {
        const sla = error.response.data.sla;

        const result = await Swal.fire({
            icon: 'warning',
            title: `Melebihi SLA ${sla.stage}`,

            text:
                `${sla.ticket}. ` +
                `Target: ${sla.target}. ` +
                `Durasi aktual: ${sla.actual}. ` +
                `Keterlambatan: ${sla.excess}.`,

            showCancelButton: true,
            confirmButtonText: sla.button,
            cancelButtonText: 'Kembali',
            confirmButtonColor: '#b91c1c',
            allowOutsideClick: false,
            allowEscapeKey: false,
            returnFocus: false,
            heightAuto: false,
            scrollbarPadding: false,
        });

        if (!result.isConfirmed) {
            error.slaCancelled = true;
            error.response.data.message = SLA_CANCELLED;
            throw error;
        }

        return api.request({
            ...error.config,

            headers: {
                ...error.config.headers,
                'X-SLA-Confirmation': sla.confirmation,
            },

            __slaConfirmed: true,
        });
    };

    const pending = queue.then(run, run);

    queue = pending.catch(() => undefined);

    return pending;
}