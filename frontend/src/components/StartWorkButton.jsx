import { useRef } from 'react';

import api from '../api/axios';

import {
    showConfirmAlert,
    showErrorAlert,
    showSuccessAlert,
} from '../utils/sweetAlert';

export default function StartWorkButton({
    record,
    endpoint,
    processing = false,
    setProcessing,
    onStarted,
}) {

    const busyRef = useRef(false);

    const hasStarted = Boolean(
        record?.work_started_at
    );

    const handleStart = async () => {

        if (
            !record?.id ||
            record.status !== 'approved' ||
            hasStarted ||
            processing ||
            busyRef.current
        ) {
            return;
        }

        busyRef.current = true;

        setProcessing?.(true);

        try {

            const confirmation =
                await showConfirmAlert({

                    title: 'Mulai Proses Layanan?',

                    text:
                        'Pastikan layanan benar-benar mulai dikerjakan. ' +
                        'Waktu mulai akan dicatat secara otomatis.',

                    icon: 'question',

                    confirmButtonText:
                        'Ya, Mulai Proses Layanan',

                    cancelButtonText:
                        'Batal',

                });

            if (!confirmation?.isConfirmed) {
                return;
            }

            const response = await api.put(
                `${endpoint}/${record.id}/start-work`
            );

            const timestamp =
                response?.data?.data?.work_started_at;

            if (
                response?.data?.success !== true ||
                !timestamp
            ) {

                throw new Error(
                    response?.data?.message ||
                    'Waktu mulai pengerjaan gagal dicatat.'
                );

            }

            onStarted?.(timestamp);

            await showSuccessAlert(
                'Berhasil',
                'Layanan HUMAS sekarang sedang diproses.'
            );

        } catch (error) {

            const errors =
                error?.response?.data?.errors;

            const firstError = errors
                ? Object.values(errors)
                    .flat()
                    .find(Boolean)
                : null;

            await showErrorAlert(
                'Gagal Mencatat Pengerjaan',

                firstError ||
                error?.response?.data?.message ||
                error?.message ||
                'Terjadi kesalahan pada server.'
            );

        } finally {

            busyRef.current = false;

            setProcessing?.(false);

        }

    };

    if (
        !record ||
        record.status !== 'approved'
    ) {
        return null;
    }

    return (

        <div className="mb-3">

            {hasStarted ? (

                <div
                    className="border ui-radius-panel p-3 text-success small fw-semibold"
                    role="status"
                >

                    <i className="bi bi-check-circle-fill me-2" />

                    Sedang Diproses

                </div>

            ) : (

                <>

                    <button
                        type="button"
                        className="btn btn-outline-primary ui-radius-control w-100"
                        disabled={processing}
                        onClick={handleStart}
                    >

                        <i className="bi bi-play-circle me-2" />

                        Mulai Proses Layanan

                    </button>

                    <div className="form-text mt-2">

                        Klik ketika layanan benar-benar mulai
                        dikerjakan.

                    </div>

                </>

            )}

        </div>

    );
}
