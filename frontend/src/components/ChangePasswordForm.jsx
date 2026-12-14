import { useRef, useState } from 'react';
import api from '../api/axios';

const emptyForm = {
    current_password: '',
    password: '',
    password_confirmation: '',
};

export default function ChangePasswordForm() {
    const [form, setForm] = useState(emptyForm);
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const submitting = useRef(false);

    const submit = async event => {
        event.preventDefault();

        if (submitting.current) return;

        setError('');
        setSuccess('');

        if (form.password !== form.password_confirmation) {
            setError('Konfirmasi password baru tidak cocok.');
            return;
        }

        if (form.password === form.current_password) {
            setError(
                'Password baru harus berbeda dari password saat ini.'
            );
            return;
        }

        submitting.current = true;
        setBusy(true);

        try {
            const response = await api.put(
                '/account/password',
                form
            );

            setForm({ ...emptyForm });
            setVisible(false);

            setSuccess(
                response.data.message ||
                'Password berhasil diubah.'
            );
        } catch (err) {
            const validationError = Object.values(
                err.response?.data?.errors || {}
            ).flat()[0];

            setError(
                validationError ||
                err.response?.data?.message ||
                'Password gagal diubah. Silakan coba kembali.'
            );
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <section className="card border-0 shadow-sm ui-radius-card mb-4">
            <div className="card-body p-4">
                <h4 className="fw-bold mb-2">
                    Ganti Password
                </h4>

                <p className="text-muted small mb-3">
                    Password baru minimal 8 karakter.
                    Perangkat lain perlu login kembali
                    setelah password diubah.
                </p>

                {error && (
                    <div
                        className="alert alert-danger"
                        role="alert"
                    >
                        {error}
                    </div>
                )}

                {success && (
                    <div
                        className="alert alert-success"
                        role="status"
                    >
                        {success}
                    </div>
                )}

                <form onSubmit={submit}>
                    <fieldset disabled={busy}>
                        {[
                            [
                                'current_password',
                                'Password Saat Ini',
                                'current-password',
                            ],
                            [
                                'password',
                                'Password Baru',
                                'new-password',
                            ],
                            [
                                'password_confirmation',
                                'Konfirmasi Password Baru',
                                'new-password',
                            ],
                        ].map(([key, label, autocomplete]) => (
                            <div
                                className="mb-3"
                                key={key}
                            >
                                <label
                                    className="form-label"
                                    htmlFor={`change-${key}`}
                                >
                                    {label}
                                </label>

                                <input
                                    id={`change-${key}`}
                                    name={key}
                                    className="form-control"
                                    type={visible ? 'text' : 'password'}
                                    autoComplete={autocomplete}
                                    required
                                    minLength={
                                        key === 'current_password'
                                            ? undefined
                                            : 8
                                    }
                                    maxLength={
                                        key === 'current_password'
                                            ? 255
                                            : 72
                                    }
                                    value={form[key]}
                                    onChange={event => {
                                        setForm(previous => ({
                                            ...previous,
                                            [key]: event.target.value,
                                        }));

                                        setError('');
                                        setSuccess('');
                                    }}
                                />
                            </div>
                        ))}

                        <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap">
                            <div className="form-check">
                                <input
                                    id="show-change-password"
                                    type="checkbox"
                                    className="form-check-input"
                                    checked={visible}
                                    onChange={event =>
                                        setVisible(event.target.checked)
                                    }
                                />

                                <label
                                    htmlFor="show-change-password"
                                    className="form-check-label small"
                                >
                                    Tampilkan password
                                </label>
                            </div>

                            <button
                                type="submit"
                                className="btn btn-danger ui-radius-control px-4"
                            >
                                {busy
                                    ? 'Menyimpan...'
                                    : 'Simpan Password'}
                            </button>
                        </div>
                    </fieldset>
                </form>
            </div>
        </section>
    );
}