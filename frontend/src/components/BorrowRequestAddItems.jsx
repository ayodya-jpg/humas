import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';

import api from '../api/axios';

import {
    showConfirmAlert,
    showErrorAlert,
    showSuccessAlert,
} from '../utils/sweetAlert';

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const errorMessage = (error) => {

    const errors = error?.response?.data?.errors;

    const first = errors
        ? Object.values(errors).flat().find(Boolean)
        : null;

    return (
        first ||
        error?.response?.data?.message ||
        error?.message ||
        'Terjadi kesalahan saat memproses barang.'
    );
};

const formatDate = (value) => {

    if (!value) return '-';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '-';
    }

    return date.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
};

const createOperationKey = () => {

    if (typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }

    const bytes = crypto.getRandomValues(
        new Uint8Array(16)
    );

    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;

    const hex = Array.from(
        bytes,
        (byte) => byte.toString(16).padStart(2, '0')
    ).join('');

    return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20),
    ].join('-');
};

export default function BorrowRequestAddItems({
    record,
    canProcess,
    processing,
    setProcessing,
    onChanged,
}) {

    const [open, setOpen] = useState(false);

    const [loading, setLoading] = useState(true);

    const [saving, setSaving] = useState(false);

    const [products, setProducts] = useState([]);

    const [history, setHistory] = useState([]);

    const [serverAllowsAddition, setServerAllowsAddition] =
        useState(false);

    const [productId, setProductId] = useState('');

    const [quantity, setQuantity] = useState('1');

    const [reason, setReason] = useState('');

    const [evidence, setEvidence] = useState(null);

    const [error, setError] = useState('');

    const [showHistory, setShowHistory] =
        useState(false);

    const busyRef = useRef(false);

    const operationRef = useRef(null);

    const recordId = record?.id;

    const requestType =
        record?.request_type || 'borrow';

    const isBorrowed =
        requestType === 'borrow' &&
        record?.status === 'borrowed';

    const eligibleStatus =
        ['pending', 'approved'].includes(record?.status) ||
        isBorrowed;

    const endpoint =
        `/borrow-requests/${recordId}/item-additions`;

    const selectedProduct = products.find(
        (product) =>
            String(product.id) === String(productId)
    );

    const existingQuantity = Number(
        selectedProduct?.existing_quantity || 0
    );

    const stock = Number(
        selectedProduct?.stock || 0
    );

    const availableQuantity = isBorrowed

        ? stock

        : Math.max(
            0,
            stock - existingQuantity
        );

    const busy = processing || saving;

    const loadData = useCallback(async () => {

        if (!recordId || !canProcess) {
            setLoading(false);
            return;
        }

        setLoading(true);
        setError('');

        try {

            const response = await api.get(
                `/borrow-requests/${recordId}/item-additions`
            );

            const data = response?.data?.data;

            if (
                !Array.isArray(data?.products) ||
                !Array.isArray(data?.history)
            ) {

                throw new Error(
                    'Format data penambahan barang tidak valid.'
                );

            }

            setProducts(data.products);

            setHistory(data.history);

            setServerAllowsAddition(
                Boolean(data.can_add)
            );

        } catch (err) {

            setProducts([]);

            setServerAllowsAddition(false);

            setError(errorMessage(err));

        } finally {

            setLoading(false);

        }

    }, [recordId, canProcess]);

    useEffect(() => {

        loadData();

    }, [loadData, record?.status]);

    const resetForm = () => {

        setProductId('');

        setQuantity('1');

        setReason('');

        setEvidence(null);

        operationRef.current = null;

    };

    const openForm = async () => {

        if (busy) return;

        resetForm();

        setOpen(true);

        await loadData();

    };

    const closeForm = () => {

        if (busy) return;

        setOpen(false);

        resetForm();

    };

    const changeEvidence = (event) => {

        const file =
            event.target.files?.[0] || null;

        if (file && file.size > MAX_FILE_SIZE) {

            event.target.value = '';

            setEvidence(null);

            void showErrorAlert(
                'Ukuran File Terlalu Besar',
                'Bukti penyerahan maksimal 5 MB.'
            );

            return;

        }

        setEvidence(file);

    };

    const submit = async (event) => {

        event.preventDefault();

        if (
            busy ||
            busyRef.current ||
            !serverAllowsAddition
        ) {
            return;
        }

        const amount = Number(quantity);

        if (
            !selectedProduct ||
            !Number.isInteger(amount) ||
            amount < 1 ||
            amount > availableQuantity
        ) {

            await showErrorAlert(
                'Jumlah Tidak Valid',
                'Pilih barang dan jumlah sesuai stok yang tersedia.'
            );

            return;

        }

        if (!reason.trim()) {

            await showErrorAlert(
                'Alasan Wajib Diisi',
                'Tuliskan alasan penambahan barang.'
            );

            return;

        }

        if (isBorrowed && !evidence) {

            await showErrorAlert(
                'Bukti Belum Tersedia',
                'Unggah bukti penyerahan barang tambahan.'
            );

            return;

        }

        busyRef.current = true;

        setSaving(true);

        setProcessing?.(true);

        try {

            const confirmation =
                await showConfirmAlert({

                    title: 'Tambahkan Barang?',

                    text: isBorrowed

                        ? 'Barang tambahan dianggap telah diserahkan dan stok akan langsung berkurang.'

                        : 'Barang akan ditambahkan ke pengajuan tanpa mengurangi stok sampai serah terima.',

                    icon: 'question',

                    confirmButtonText:
                        'Ya, Tambahkan',

                    cancelButtonText:
                        'Batal',

                });

            if (!confirmation?.isConfirmed) {
                return;
            }

            /*
             * Operation key dipertahankan saat
             * request gagal agar percobaan ulang
             * tidak menggandakan barang.
             */

            if (!operationRef.current) {

                operationRef.current =
                    createOperationKey();

            }

            const payload = new FormData();

            payload.append(
                'product_id',
                productId
            );

            payload.append(
                'quantity',
                String(amount)
            );

            payload.append(
                'reason',
                reason.trim()
            );

            payload.append(
                'operation_key',
                operationRef.current
            );

            payload.append(
                'expected_status',
                record.status
            );

            if (evidence) {

                payload.append(
                    'additional_evidence',
                    evidence
                );

            }

            const response = await api.post(
                endpoint,
                payload
            );

            if (response?.data?.success !== true) {

                throw new Error(
                    'Penambahan barang belum berhasil dikonfirmasi.'
                );

            }

            resetForm();

            setOpen(false);

            await showSuccessAlert(
                'Berhasil',
                response.data.message ||
                    'Barang berhasil ditambahkan.'
            );

            await loadData();

            await onChanged?.();

            window.dispatchEvent(
                new Event(
                    'humas:notifications:refresh'
                )
            );

        } catch (err) {

            await showErrorAlert(
                'Gagal Menambahkan Barang',
                errorMessage(err)
            );

        } finally {

            busyRef.current = false;

            setSaving(false);

            setProcessing?.(false);

        }

    };

    const downloadEvidence = async (item) => {

        try {

            const response = await api.get(
                `${endpoint}/${item.id}/evidence`,
                {
                    responseType: 'blob',
                }
            );

            const url = URL.createObjectURL(
                response.data
            );

            const anchor =
                document.createElement('a');

            anchor.href = url;

            anchor.download =
                item.evidence_name ||
                'bukti-penyerahan-tambahan';

            document.body.appendChild(anchor);

            anchor.click();

            anchor.remove();

            window.setTimeout(
                () => URL.revokeObjectURL(url),
                1000
            );

        } catch (err) {

            await showErrorAlert(
                'Gagal Mengunduh Bukti',
                errorMessage(err)
            );

        }

    };

    if (!canProcess || !recordId) {
        return null;
    }

    return (

        <div className="mb-4">

            <div className="d-flex flex-wrap gap-2">

                {eligibleStatus && (

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-primary ui-radius-control px-3"
                        disabled={
                            busy ||
                            loading ||
                            !serverAllowsAddition ||
                            open
                        }
                        onClick={openForm}
                    >

                        <i className="bi bi-plus-circle me-2" />

                        Tambah Barang

                    </button>

                )}

                {history.length > 0 && (

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary ui-radius-control px-3"
                        onClick={() =>
                            setShowHistory(
                                (previous) => !previous
                            )
                        }
                    >

                        <i className="bi bi-clock-history me-2" />

                        Riwayat Penambahan ({history.length})

                    </button>

                )}

            </div>

            {error && (

                <div className="alert alert-warning small mt-3">

                    {error}

                    <button
                        type="button"
                        className="btn btn-link btn-sm"
                        onClick={loadData}
                        disabled={busy || loading}
                    >
                        Coba Lagi
                    </button>

                </div>

            )}

            {open && (

                <div className="border ui-radius-panel p-3 p-lg-4 mt-3">

                    <h6 className="fw-bold mb-3">
                        Tambah Barang pada Pengajuan
                    </h6>

                    {isBorrowed && (

                        <div className="alert alert-warning small">

                            Barang tambahan harus benar-benar
                            diserahkan kepada pemohon.
                            Stok akan langsung dikurangi dan
                            bukti tambahan wajib diunggah.

                        </div>

                    )}

                    <form onSubmit={submit}>

                        <div className="row g-3">

                            <div className="col-md-8">

                                <label
                                    className="form-label fw-semibold"
                                    htmlFor="additional-product"
                                >
                                    Pilih Barang *
                                </label>

                                <select
                                    id="additional-product"
                                    className="form-select"
                                    value={productId}
                                    disabled={busy || loading}
                                    required
                                    onChange={(event) => {

                                        setProductId(
                                            event.target.value
                                        );

                                        setQuantity('1');

                                    }}
                                >

                                    <option value="">
                                        Pilih barang tersedia
                                    </option>

                                    {products.map((product) => {

                                        const capacity = isBorrowed

                                            ? Number(product.stock)

                                            : Number(product.stock) -
                                                Number(
                                                    product.existing_quantity
                                                );

                                        return (

                                            <option
                                                key={product.id}
                                                value={product.id}
                                                disabled={capacity < 1}
                                            >

                                                {product.name}
                                                {' — '}
                                                Stok {product.stock}

                                            </option>

                                        );

                                    })}

                                </select>

                            </div>

                            <div className="col-md-4">

                                <label
                                    className="form-label fw-semibold"
                                    htmlFor="additional-quantity"
                                >
                                    Jumlah Tambahan *
                                </label>

                                <input
                                    id="additional-quantity"
                                    type="number"
                                    min="1"
                                    max={
                                        selectedProduct
                                            ? availableQuantity
                                            : undefined
                                    }
                                    step="1"
                                    className="form-control"
                                    value={quantity}
                                    disabled={busy || !selectedProduct}
                                    required
                                    onChange={(event) =>
                                        setQuantity(
                                            event.target.value
                                        )
                                    }
                                />

                            </div>

                            {selectedProduct && (

                                <div className="col-12">

                                    <div className="bg-light border ui-radius-panel p-3 small">

                                        <div>
                                            Jumlah sebelumnya: {existingQuantity}
                                        </div>

                                        <div>
                                            Stok saat ini: {stock}
                                        </div>

                                        <div className="fw-semibold text-success">
                                            Maksimal tambahan: {availableQuantity}
                                        </div>

                                    </div>

                                </div>

                            )}

                            <div className="col-12">

                                <label
                                    className="form-label fw-semibold"
                                    htmlFor="additional-reason"
                                >
                                    Alasan Penambahan *
                                </label>

                                <textarea
                                    id="additional-reason"
                                    className="form-control"
                                    rows={3}
                                    maxLength={1000}
                                    value={reason}
                                    disabled={busy}
                                    required
                                    placeholder="Jelaskan alasan penambahan barang..."
                                    onChange={(event) =>
                                        setReason(
                                            event.target.value
                                        )
                                    }
                                />

                            </div>

                            {isBorrowed && (

                                <div className="col-12">

                                    <label
                                        className="form-label fw-semibold"
                                        htmlFor="additional-evidence"
                                    >
                                        Bukti Penyerahan Tambahan *
                                    </label>

                                    <input
                                        id="additional-evidence"
                                        type="file"
                                        className="form-control"
                                        accept=".pdf,.jpg,.jpeg,.png"
                                        disabled={busy}
                                        required
                                        onChange={changeEvidence}
                                    />

                                    <div className="form-text">

                                        PDF, JPG, JPEG, atau PNG.
                                        Maksimal 5 MB.

                                    </div>

                                </div>

                            )}

                        </div>

                        <div className="d-flex justify-content-end gap-2 mt-4">

                            <button
                                type="button"
                                className="btn btn-outline-secondary btn-sm"
                                disabled={busy}
                                onClick={closeForm}
                            >
                                Batal
                            </button>

                            <button
                                type="submit"
                                className="btn btn-success btn-sm px-3"
                                disabled={
                                    busy ||
                                    loading ||
                                    !serverAllowsAddition ||
                                    !selectedProduct ||
                                    availableQuantity < 1
                                }
                            >

                                {saving
                                    ? 'Menyimpan...'
                                    : 'Simpan Barang'}

                            </button>

                        </div>

                    </form>

                </div>

            )}

            {showHistory && history.length > 0 && (

                <div className="border ui-radius-panel p-3 mt-3">

                    <h6 className="fw-bold mb-3">

                        Riwayat Penambahan Barang

                    </h6>

                    <div className="table-responsive">

                        <table className="table table-sm align-middle mb-0">

                            <thead className="table-light">

                                <tr>
                                    <th>Barang</th>
                                    <th>Perubahan</th>
                                    <th>Admin</th>
                                    <th>Alasan</th>
                                    <th>Bukti</th>
                                </tr>

                            </thead>

                            <tbody>

                                {history.map((item) => (

                                    <tr key={item.id}>

                                        <td>

                                            <div className="fw-semibold">

                                                {item.product_name}

                                            </div>

                                            <div className="small text-muted">

                                                {formatDate(item.created_at)}

                                            </div>

                                        </td>

                                        <td>

                                            <span className="text-success fw-semibold">

                                                +{item.quantity_added}

                                            </span>

                                            <div className="small text-muted">

                                                {item.quantity_before}
                                                {' → '}
                                                {item.quantity_after}

                                            </div>

                                        </td>

                                        <td>{item.admin_name}</td>

                                        <td className="text-break">

                                            {item.reason}

                                        </td>

                                        <td>

                                            {item.has_evidence ? (

                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary"
                                                    onClick={() =>
                                                        downloadEvidence(item)
                                                    }
                                                >

                                                    <i className="bi bi-download" />

                                                </button>

                                            ) : '-'}

                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                </div>

            )}

        </div>

    );
}
