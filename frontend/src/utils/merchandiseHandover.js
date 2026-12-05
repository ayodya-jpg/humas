import Swal from 'sweetalert2';
import api from '../api/axios';
import { showErrorAlert } from './sweetAlert';

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export async function selectMerchandiseHandover() {
    const result = await Swal.fire({
        title: 'Selesaikan Pengajuan',

        html: `
            <div class="text-start">
                <p class="small text-muted mb-3">
                    Pastikan merchandise sudah diserahkan.
                </p>

                <label
                    for="handover-file"
                    class="form-label fw-semibold"
                >
                    Bukti Penyerahan
                    <span class="text-danger">*</span>
                </label>

                <input
                    id="handover-file"
                    class="form-control"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                />

                <div class="form-text mb-3">
                    PDF, JPG, JPEG, PNG. Maksimal 5 MB.
                </div>

                <label
                    for="handover-note"
                    class="form-label fw-semibold"
                >
                    Catatan
                    <span class="text-muted fw-normal">
                        (Opsional)
                    </span>
                </label>

                <textarea
                    id="handover-note"
                    class="form-control"
                    rows="2"
                    maxlength="2000"
                    placeholder="Tambahkan catatan..."
                ></textarea>
            </div>
        `,

        width: 440,

        heightAuto: false,

        showCancelButton: true,

        confirmButtonText: 'Simpan & Selesaikan',

        cancelButtonText: 'Batal',

        confirmButtonColor: '#15803d',

        cancelButtonColor: '#64748b',

        reverseButtons: true,

        focusConfirm: false,

        allowOutsideClick: false,

        customClass: {
            popup: 'rounded-4',
            confirmButton: 'rounded-pill px-3',
            cancelButton: 'rounded-pill px-3',
        },

        preConfirm: () => {
            const popup = Swal.getPopup();

            const file = popup
                ?.querySelector('#handover-file')
                ?.files?.[0];

            const note = popup
                ?.querySelector('#handover-note')
                ?.value?.trim() || '';

            if (!file) {
                Swal.showValidationMessage(
                    'Bukti penyerahan wajib dipilih.'
                );

                return false;
            }

            if (file.size > MAX_FILE_SIZE) {
                Swal.showValidationMessage(
                    'Ukuran file maksimal 5 MB.'
                );

                return false;
            }

            if (!/\.(pdf|jpg|jpeg|png)$/i.test(file.name)) {
                Swal.showValidationMessage(
                    'Gunakan PDF, JPG, JPEG, atau PNG.'
                );

                return false;
            }

            return { file, note };
        },
    });

    if (!result.isConfirmed || !result.value?.file) {
        return null;
    }

    const payload = new FormData();

    /*
     * PHP menerima multipart melalui POST.
     * Laravel membaca _method sebagai PUT.
     */

    payload.append('_method', 'PUT');

    payload.append(
        'handover_evidence',
        result.value.file
    );

    if (result.value.note) {
        payload.append(
            'admin_note',
            result.value.note
        );
    }

    return payload;
}

export async function downloadMerchandiseHandover(id) {
    try {
        const response = await api.get(
            `/orders/${id}/handover-evidence`,
            {
                responseType: 'blob',
            }
        );

        const disposition =
            response.headers['content-disposition'] || '';

        const filename = disposition.match(
            /filename="?([^";]+)"?/i
        )?.[1]?.trim() || `bukti-penyerahan-${id}`;

        const url = URL.createObjectURL(response.data);

        const link = document.createElement('a');

        link.href = url;
        link.download = filename;

        document.body.appendChild(link);

        link.click();
        link.remove();

        window.setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);

    } catch {
        await showErrorAlert(
            'Gagal Mengunduh',
            'Bukti tidak tersedia atau kamu tidak memiliki hak akses.'
        );
    }
}