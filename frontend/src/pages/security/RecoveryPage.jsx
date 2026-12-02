import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';

import { Link } from 'react-router-dom';
import api from '../../api/axios';

const QUESTION_OPTIONS = [
    {
        id: 1,
        label: 'Siapa nama guru favorit Anda saat sekolah dasar?',
    },
    {
        id: 2,
        label: 'Apa nama hewan peliharaan pertama Anda?',
    },
    {
        id: 3,
        label: 'Apa nama panggilan Anda semasa kecil?',
    },
    {
        id: 4,
        label: 'Apa judul buku yang paling berkesan bagi Anda?',
    },
    {
        id: 5,
        label: 'Apa makanan favorit Anda semasa kecil?',
    },
    {
        id: 6,
        label: 'Apa nama permainan favorit Anda semasa kecil?',
    },
    {
        id: 7,
        label: 'Siapa karakter fiksi favorit Anda?',
    },
    {
        id: 8,
        label: 'Apa nama sahabat pertama Anda saat sekolah?',
    },
];

const STATUS_LABELS = {
    pending: 'Menunggu persetujuan',
    approved: 'Disetujui',
    rejected: 'Ditolak',
    expired: 'Kedaluwarsa',
    completed: 'Selesai',
};

const RECOVERY_CONFIG = {
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
};

const getError = (error) => {
    const errors = error?.response?.data?.errors;

    if (errors) {
        return Object.values(errors).flat()[0];
    }

    if (error?.response?.status === 429) {
        return 'Terlalu banyak percobaan. Silakan coba kembali beberapa saat lagi.';
    }

    return (
        error?.response?.data?.message ||
        'Permintaan gagal. Silakan coba kembali.'
    );
};

const getStatusClass = (status) => {
    switch (status) {
        case 'approved':
        case 'completed':
            return 'text-success';

        case 'rejected':
        case 'expired':
            return 'text-danger';

        case 'pending':
            return 'text-warning-emphasis';

        default:
            return 'text-secondary';
    }
};

export default function RecoveryPage() {
    const [username, setUsername] = useState('');
    const [questionId, setQuestionId] = useState('');
    const [answer, setAnswer] = useState('');

    const [status, setStatus] = useState('');
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');

    const [showAnswer, setShowAnswer] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const [initializing, setInitializing] = useState(true);
    const [busy, setBusy] = useState(false);

    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');

    const requestInProgress = useRef(false);
    const initialized = useRef(false);

    /*
    |--------------------------------------------------------------------------
    | Pemeriksaan Status Pemulihan
    |--------------------------------------------------------------------------
    |
    | Token pemulihan dibaca oleh backend melalui
    | cookie HttpOnly, bukan dari input pengguna.
    |
    */

    const checkStatus = useCallback(
        async (initial = false) => {
            if (requestInProgress.current) {
                return;
            }

            requestInProgress.current = true;

            setBusy(true);
            setError('');

            try {
                const response = await api.post(
                    '/account/recovery/status',
                    {},
                    RECOVERY_CONFIG
                );

                const nextStatus =
                    response?.data?.data?.status;

                if (!Object.hasOwn(STATUS_LABELS, nextStatus)) {
                    throw new Error(
                        'Status pemulihan tidak valid.'
                    );
                }

                setStatus(nextStatus);
                setNotice('');

                if (nextStatus !== 'approved') {
                    setPassword('');
                    setConfirmation('');
                }
            } catch (err) {
                const responseStatus =
                    err?.response?.data?.data?.status;

                if (responseStatus === 'no_session') {
                    setStatus('');
                    setNotice('');
                    setPassword('');
                    setConfirmation('');

                    if (!initial) {
                        setError(
                            'Sesi pemulihan telah berakhir. Silakan ajukan kembali.'
                        );
                    }

                    return;
                }

                setError(getError(err));
            } finally {
                requestInProgress.current = false;

                setBusy(false);
                setInitializing(false);
            }
        },
        []
    );

    /*
    |--------------------------------------------------------------------------
    | Pemeriksaan Sesi Saat Halaman Dibuka
    |--------------------------------------------------------------------------
    */

    useEffect(() => {
        if (initialized.current) {
            return;
        }

        initialized.current = true;

        // Bersihkan penyimpanan kode dari versi lama.
        sessionStorage.removeItem(
            'humas_account_recovery_code'
        );

        checkStatus(true);
    }, [checkStatus]);

    /*
    |--------------------------------------------------------------------------
    | Pengajuan Pemulihan Akun
    |--------------------------------------------------------------------------
    */

    const submitRequest = async (event) => {
        event.preventDefault();

        if (requestInProgress.current) {
            return;
        }

        setError('');
        setNotice('');

        if (!username.trim()) {
            setError('Username wajib diisi.');
            return;
        }

        if (!questionId) {
            setError('Pilih pertanyaan keamanan terlebih dahulu.');
            return;
        }

        if (!answer.trim()) {
            setError('Jawaban rahasia wajib diisi.');
            return;
        }

        requestInProgress.current = true;
        setBusy(true);

        try {
            const response = await api.post(
                '/account/recovery/request',
                {
                    username: username.trim(),
                    question_id: Number(questionId),
                    answer,
                },
                RECOVERY_CONFIG
            );

            if (
                response?.data?.success !== true ||
                response?.data?.data?.status !== 'pending'
            ) {
                throw new Error(
                    'Respons pemulihan tidak valid.'
                );
            }

            setAnswer('');
            setUsername('');
            setQuestionId('');
            setShowAnswer(false);
            setStatus('pending');

            setNotice(
                'Permintaan telah diterima untuk diperiksa.'
            );
        } catch (err) {
            setError(getError(err));
        } finally {
            requestInProgress.current = false;
            setBusy(false);
        }
    };

    /*
    |--------------------------------------------------------------------------
    | Reset Password
    |--------------------------------------------------------------------------
    */

    const resetPassword = async (event) => {
        event.preventDefault();

        if (
            requestInProgress.current ||
            status !== 'approved'
        ) {
            return;
        }

        setError('');
        setNotice('');

        if (password.length < 8) {
            setError('Password minimal 8 karakter.');
            return;
        }

        if (new TextEncoder().encode(password).length > 72) {
            setError('Password maksimal 72 byte.');
            return;
        }

        if (
            !/[A-Z]/.test(password) ||
            !/[a-z]/.test(password) ||
            !/[0-9]/.test(password)
        ) {
            setError(
                'Password harus mengandung huruf besar, huruf kecil, dan angka.'
            );

            return;
        }

        if (password !== confirmation) {
            setError('Konfirmasi password tidak sesuai.');
            return;
        }

        requestInProgress.current = true;
        setBusy(true);

        try {
            const response = await api.post(
                '/account/recovery/reset',
                {
                    password,
                    password_confirmation: confirmation,
                },
                RECOVERY_CONFIG
            );

            if (response?.data?.success !== true) {
                throw new Error(
                    'Password belum berhasil diperbarui.'
                );
            }

            setPassword('');
            setConfirmation('');
            setShowPassword(false);
            setStatus('completed');

            // Bersihkan sesi login lokal.
            localStorage.removeItem('admin_token');
            localStorage.removeItem('admin_user');

            sessionStorage.removeItem(
                'humas_account_recovery_code'
            );
        } catch (err) {
            const responseStatus =
                err?.response?.data?.data?.status;

            if (responseStatus === 'no_session') {
                setStatus('');
                setPassword('');
                setConfirmation('');
            }

            setError(getError(err));
        } finally {
            requestInProgress.current = false;
            setBusy(false);
        }
    };

    /*
    |--------------------------------------------------------------------------
    | Pengajuan Ulang
    |--------------------------------------------------------------------------
    */

    const startAgain = () => {
        setStatus('');
        setUsername('');
        setQuestionId('');
        setAnswer('');
        setPassword('');
        setConfirmation('');
        setShowAnswer(false);
        setShowPassword(false);
        setNotice('');
        setError('');
    };

    /*
    |--------------------------------------------------------------------------
    | Tampilan Halaman
    |--------------------------------------------------------------------------
    */

    return (
        <main
            className="min-vh-100 d-flex align-items-center justify-content-center p-3"
            style={{
                backgroundColor: '#f4f5f7',
            }}
        >
            <section
                className="card border rounded-3 w-100"
                style={{
                    maxWidth: 480,
                    borderColor: '#e5e7eb',
                }}
            >
                <div className="card-body p-4 p-md-5">

                    {/* Header */}

                    <header className="text-center mb-4">
                        <div className="text-danger mb-3">
                            <i
                                className="bi bi-shield-check fs-1"
                                aria-hidden="true"
                            />
                        </div>

                        <h1 className="h4 fw-bold mb-2">
                            Pemulihan Akun
                        </h1>

                        <p className="small text-muted mb-0">
                            HUMAS &amp; SEKPiM
                            <br />
                            Telkom University Surabaya
                        </p>
                    </header>

                    {/* Pesan Validasi */}

                    {error && (
                        <div
                            className="alert alert-danger small"
                            role="alert"
                        >
                            {error}
                        </div>
                    )}

                    {notice && (
                        <div
                            className="alert alert-info small"
                            role="status"
                        >
                            {notice}
                        </div>
                    )}

                    {/* Pemeriksaan Sesi */}

                    {initializing && (
                        <div
                            className="text-center py-4"
                            role="status"
                        >
                            <div
                                className="spinner-border spinner-border-sm text-danger"
                                aria-hidden="true"
                            />

                            <p className="small text-muted mt-3 mb-0">
                                Memeriksa sesi pemulihan...
                            </p>
                        </div>
                    )}

                    {/* Form Pengajuan Pemulihan */}

                    {!initializing && !status && (
                        <>
                            <p className="small text-muted mb-4">
                                Masukkan username dan jawaban
                                pertanyaan keamanan yang telah
                                Anda atur sebelumnya.
                            </p>

                            <form onSubmit={submitRequest}>

                                <div className="mb-3">
                                    <label
                                        htmlFor="recoverUser"
                                        className="form-label fw-semibold"
                                    >
                                        Username
                                    </label>

                                    <input
                                        id="recoverUser"
                                        type="text"
                                        className="form-control"
                                        placeholder="Masukkan username"
                                        autoComplete="username"
                                        maxLength={100}
                                        required
                                        disabled={busy}
                                        value={username}
                                        onChange={(event) =>
                                            setUsername(
                                                event.target.value
                                            )
                                        }
                                    />
                                </div>

                                <div className="mb-3">
                                    <label
                                        htmlFor="recoverQuestion"
                                        className="form-label fw-semibold"
                                    >
                                        Pertanyaan Keamanan
                                    </label>

                                    <select
                                        id="recoverQuestion"
                                        className="form-select"
                                        required
                                        disabled={busy}
                                        value={questionId}
                                        onChange={(event) =>
                                            setQuestionId(
                                                event.target.value
                                            )
                                        }
                                    >
                                        <option value="">
                                            Pilih pertanyaan keamanan
                                        </option>

                                        {QUESTION_OPTIONS.map(
                                            (item) => (
                                                <option
                                                    key={item.id}
                                                    value={item.id}
                                                >
                                                    {item.label}
                                                </option>
                                            )
                                        )}
                                    </select>
                                </div>

                                <div className="mb-4">
                                    <label
                                        htmlFor="recoverAnswer"
                                        className="form-label fw-semibold"
                                    >
                                        Jawaban Rahasia
                                    </label>

                                    <div className="input-group">
                                        <input
                                            id="recoverAnswer"
                                            type={
                                                showAnswer
                                                    ? 'text'
                                                    : 'password'
                                            }
                                            className="form-control"
                                            placeholder="Masukkan jawaban rahasia"
                                            autoComplete="off"
                                            maxLength={200}
                                            required
                                            disabled={busy}
                                            value={answer}
                                            onChange={(event) =>
                                                setAnswer(
                                                    event.target.value
                                                )
                                            }
                                        />

                                        <button
                                            type="button"
                                            className="btn btn-outline-secondary"
                                            disabled={busy}
                                            aria-label={
                                                showAnswer
                                                    ? 'Sembunyikan jawaban'
                                                    : 'Lihat jawaban'
                                            }
                                            onClick={() =>
                                                setShowAnswer(
                                                    (previous) =>
                                                        !previous
                                                )
                                            }
                                        >
                                            <i
                                                className={`bi ${
                                                    showAnswer
                                                        ? 'bi-eye-slash'
                                                        : 'bi-eye'
                                                }`}
                                            />
                                        </button>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    className="btn btn-danger w-100"
                                    disabled={busy}
                                >
                                    {busy ? (
                                        <>
                                            <span className="spinner-border spinner-border-sm me-2" />
                                            Mengirim...
                                        </>
                                    ) : (
                                        'Ajukan Pemulihan'
                                    )}
                                </button>

                            </form>

                            <p className="small text-muted mt-3 mb-0">
                                Permintaan pemulihan harus
                                diverifikasi dan disetujui oleh
                                Superadmin.
                            </p>
                        </>
                    )}

                    {/* Status Pemulihan */}

                    {!initializing &&
                        status &&
                        status !== 'completed' && (
                            <>
                                <div className="border-top border-bottom py-3 mb-3">

                                    <div className="small text-muted mb-1">
                                        Status Pemulihan
                                    </div>

                                    <div
                                        className={`fw-semibold ${getStatusClass(
                                            status
                                        )}`}
                                        role="status"
                                    >
                                        {STATUS_LABELS[status]}
                                    </div>

                                </div>

                                {/* Menunggu Persetujuan */}

                                {status === 'pending' && (
                                    <>
                                        <p className="small text-muted">
                                            Permintaan hanya akan
                                            diproses apabila data
                                            keamanan yang Anda
                                            masukkan sesuai.
                                        </p>

                                        <p className="small text-muted">
                                            Hubungi Superadmin melalui
                                            saluran resmi untuk
                                            melakukan verifikasi
                                            identitas.
                                        </p>

                                        <p className="small text-muted">
                                            Gunakan browser yang sama
                                            untuk melanjutkan pemulihan.
                                            Sesi berlaku maksimal
                                            24 jam.
                                        </p>

                                        <button
                                            type="button"
                                            className="btn btn-outline-danger w-100"
                                            disabled={busy}
                                            onClick={() =>
                                                checkStatus()
                                            }
                                        >
                                            {busy ? (
                                                <>
                                                    <span className="spinner-border spinner-border-sm me-2" />
                                                    Memeriksa...
                                                </>
                                            ) : (
                                                <>
                                                    <i className="bi bi-arrow-clockwise me-2" />
                                                    Periksa Status
                                                </>
                                            )}
                                        </button>
                                    </>
                                )}

                                {/* Pemulihan Disetujui */}

                                {status === 'approved' && (
                                    <>
                                        <p className="small text-muted mb-4">
                                            Permintaan pemulihan telah
                                            disetujui. Silakan buat
                                            password baru untuk akun Anda.
                                        </p>

                                        <form
                                            onSubmit={resetPassword}
                                        >
                                            <div className="mb-3">

                                                <label
                                                    htmlFor="newPassword"
                                                    className="form-label fw-semibold"
                                                >
                                                    Password Baru
                                                </label>

                                                <div className="input-group">
                                                    <input
                                                        id="newPassword"
                                                        type={
                                                            showPassword
                                                                ? 'text'
                                                                : 'password'
                                                        }
                                                        className="form-control"
                                                        autoComplete="new-password"
                                                        placeholder="Masukkan password baru"
                                                        minLength={8}
                                                        maxLength={72}
                                                        required
                                                        disabled={busy}
                                                        value={password}
                                                        onChange={(event) =>
                                                            setPassword(
                                                                event.target.value
                                                            )
                                                        }
                                                    />

                                                    <button
                                                        type="button"
                                                        className="btn btn-outline-secondary"
                                                        disabled={busy}
                                                        aria-label={
                                                            showPassword
                                                                ? 'Sembunyikan password'
                                                                : 'Lihat password'
                                                        }
                                                        onClick={() =>
                                                            setShowPassword(
                                                                (previous) =>
                                                                    !previous
                                                            )
                                                        }
                                                    >
                                                        <i
                                                            className={`bi ${
                                                                showPassword
                                                                    ? 'bi-eye-slash'
                                                                    : 'bi-eye'
                                                            }`}
                                                        />
                                                    </button>
                                                </div>

                                                <div className="form-text">
                                                    Minimal 8 karakter,
                                                    terdiri dari huruf
                                                    besar, huruf kecil,
                                                    dan angka.
                                                </div>
                                            </div>

                                            <div className="mb-4">
                                                <label
                                                    htmlFor="confirmPassword"
                                                    className="form-label fw-semibold"
                                                >
                                                    Konfirmasi Password
                                                </label>

                                                <input
                                                    id="confirmPassword"
                                                    type={
                                                        showPassword
                                                            ? 'text'
                                                            : 'password'
                                                    }
                                                    className="form-control"
                                                    placeholder="Ulangi password baru"
                                                    autoComplete="new-password"
                                                    maxLength={72}
                                                    required
                                                    disabled={busy}
                                                    value={confirmation}
                                                    onChange={(event) =>
                                                        setConfirmation(
                                                            event.target.value
                                                        )
                                                    }
                                                />
                                            </div>

                                            <button
                                                type="submit"
                                                className="btn btn-success w-100"
                                                disabled={busy}
                                            >
                                                {busy ? (
                                                    <>
                                                        <span className="spinner-border spinner-border-sm me-2" />
                                                        Menyimpan...
                                                    </>
                                                ) : (
                                                    'Simpan Password Baru'
                                                )}
                                            </button>
                                        </form>
                                    </>
                                )}

                                {/* Ditolak */}

                                {status === 'rejected' && (
                                    <>
                                        <p className="small text-muted">
                                            Permintaan pemulihan
                                            tidak disetujui.
                                            Hubungi pengelola akun
                                            untuk informasi lebih lanjut.
                                        </p>

                                        <button
                                            type="button"
                                            className="btn btn-outline-secondary w-100"
                                            disabled={busy}
                                            onClick={startAgain}
                                        >
                                            Ajukan Ulang
                                        </button>
                                    </>
                                )}

                                {/* Kedaluwarsa */}

                                {status === 'expired' && (
                                    <>
                                        <p className="small text-muted">
                                            Masa berlaku pemulihan
                                            telah berakhir.
                                            Silakan ajukan permintaan
                                            baru.
                                        </p>

                                        <button
                                            type="button"
                                            className="btn btn-outline-danger w-100"
                                            disabled={busy}
                                            onClick={startAgain}
                                        >
                                            Ajukan Ulang
                                        </button>
                                    </>
                                )}
                            </>
                        )}

                    {/* Pemulihan Berhasil */}

                    {!initializing &&
                        status === 'completed' && (
                            <div className="text-center py-3">

                                <i
                                    className="bi bi-check-circle text-success display-5"
                                    aria-hidden="true"
                                />

                                <h2 className="h5 fw-semibold mt-3">
                                    Pemulihan Berhasil
                                </h2>

                                <p className="small text-muted mb-3">
                                    Password berhasil diperbarui.
                                    Silakan masuk kembali menggunakan
                                    password baru Anda.
                                </p>

                                <Link
                                    to="/login"
                                    replace
                                    className="btn btn-danger w-100"
                                >
                                    Masuk Sistem
                                </Link>

                            </div>
                        )}

                    {/* Kembali ke Login */}

                    {!initializing &&
                        status !== 'completed' && (
                            <div className="text-center mt-4">
                                <Link
                                    to="/login"
                                    className="small text-danger text-decoration-none fw-semibold"
                                >
                                    <i className="bi bi-arrow-left me-1" />
                                    Kembali ke Login
                                </Link>
                            </div>
                        )}

                </div>
            </section>
        </main>
    );
}
