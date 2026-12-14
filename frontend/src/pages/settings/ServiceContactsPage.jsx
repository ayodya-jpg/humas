
import {
    useCallback,
    useEffect,
    useState,
} from 'react';

import api from '../../api/axios';

import {
    getStoredUser,
    hasPermission,
} from '../../components/ProtectedRoute';

import {
    showErrorAlert,
    showSuccessAlert,
} from '../../utils/sweetAlert';

const PUBLIC_ENDPOINT = '/service-contacts';

const ADMIN_ENDPOINT = '/admin/service-contacts';

const getErrorMessage = (error) => {

    const errors = error?.response?.data?.errors;

    if (errors) {

        const first = Object.values(errors)
            .flat()
            .find(Boolean);

        if (first) return first;
    }

    return (
        error?.response?.data?.message ||
        error?.message ||
        'Terjadi kesalahan saat memproses kontak layanan.'
    );
};

const formatPhone = (phone) => {

    const value = String(phone || '');

    return value.startsWith('62')
        ? `0${value.slice(2)}`
        : value;
};

/*
|--------------------------------------------------------------------------
| KOMPONEN KONTAK UNTUK HALAMAN PENGAJUAN
|--------------------------------------------------------------------------
*/

export function ServiceContactPanel({
    serviceKey = '',
    group = '',
    title = 'Butuh bantuan?',
    description = 'Hubungi PIC layanan apabila membutuhkan informasi atau tindak lanjut.',
}) {

    const [contacts, setContacts] = useState([]);

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState('');

    const [reload, setReload] = useState(0);

    useEffect(() => {

        let active = true;

        const load = async () => {

            setLoading(true);
            setError('');

            try {

                const response = await api.get(
                    PUBLIC_ENDPOINT
                );

                const data = response?.data?.data;

                if (!Array.isArray(data)) {
                    throw new Error(
                        'Format kontak layanan tidak valid.'
                    );
                }

                if (active) {
                    setContacts(data);
                }

            } catch (err) {

                if (active) {
                    setContacts([]);
                    setError(getErrorMessage(err));
                }

            } finally {

                if (active) {
                    setLoading(false);
                }

            }

        };

        load();

        return () => {
            active = false;
        };

    }, [reload]);

    const visibleContacts = contacts.filter(
        (contact) =>
            contact.is_active &&
            (
                serviceKey
                    ? contact.service_key === serviceKey
                    : contact.service_group === group
            )
    );

    return (

        <section className="border ui-radius-panel bg-white p-3 mb-3 mt-3">

            <div className="d-flex align-items-start gap-3">

                <div
                    className="bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: 42, height: 42 }}
                >
                    <i className="bi bi-headset fs-5" />
                </div>

                <div className="flex-grow-1">

                    <h6 className="fw-bold mb-1">
                        {title}
                    </h6>

                    <p className="small text-muted mb-3">
                        {description}
                    </p>

                    {loading ? (

                        <div className="small text-muted">

                            <span className="spinner-border spinner-border-sm me-2" />

                            Memuat kontak layanan...

                        </div>

                    ) : error ? (

                        <div className="small text-danger">

                            Informasi kontak gagal dimuat.

                            <button
                                type="button"
                                className="btn btn-link btn-sm"
                                onClick={() =>
                                    setReload((value) => value + 1)
                                }
                            >
                                Coba lagi
                            </button>

                        </div>

                    ) : visibleContacts.length === 0 ? (

                        <div className="small text-muted">
                            Kontak belum tersedia.
                            Silakan hubungi unit melalui saluran resmi.
                        </div>

                    ) : (

                        <div className="row g-2">

                            {visibleContacts.map((contact) => (

                                <div
                                    key={contact.id}
                                    className={
                                        group
                                            ? 'col-12 col-md-6 col-xl-4'
                                            : 'col-12'
                                    }
                                >

                                    <div className="border ui-radius-panel p-3 h-100">

                                        <div className="small text-muted">
                                            {contact.service_label}
                                        </div>

                                        <div className="fw-semibold mt-1 mb-2">
                                            {contact.pic_name}
                                        </div>

                                        <div className="d-flex flex-wrap gap-2">

                                            {contact.phone && (

                                                <a
                                                    href={`https://wa.me/${contact.phone}?text=${encodeURIComponent(
                                                        `Halo ${contact.pic_name}, saya ingin menanyakan layanan ${contact.service_label}.`
                                                    )}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn btn-sm btn-outline-success"
                                                >

                                                    <i className="bi bi-whatsapp me-1" />

                                                    {formatPhone(contact.phone)}

                                                </a>

                                            )}

                                            {contact.email && (

                                                <a
                                                    href={`mailto:${contact.email}`}
                                                    className="btn btn-sm btn-outline-primary text-break"
                                                >

                                                    <i className="bi bi-envelope me-1" />

                                                    {contact.email}

                                                </a>

                                            )}

                                        </div>

                                    </div>

                                </div>

                            ))}

                        </div>

                    )}

                </div>

            </div>

        </section>

    );
}

/*
|--------------------------------------------------------------------------
| HALAMAN PENGATURAN SUPERADMIN
|--------------------------------------------------------------------------
*/

export default function ServiceContactsPage() {

    const currentUser = getStoredUser();

    const canView = hasPermission(
        currentUser,
        'settings.contacts.view'
    );

    const canManage = hasPermission(
        currentUser,
        'settings.contacts.manage'
    );

    const [contacts, setContacts] = useState([]);

    const [loading, setLoading] = useState(true);

    const [savingId, setSavingId] = useState(null);

    const [editingId, setEditingId] = useState(null);

    const [search, setSearch] = useState('');

    const [group, setGroup] = useState('all');

    const [error, setError] = useState('');

    const [draft, setDraft] = useState(null);

    const loadContacts = useCallback(async () => {

        if (!canView) {
            setLoading(false);
            return;
        }

        setLoading(true);
        setError('');

        try {

            const response = await api.get(
                ADMIN_ENDPOINT
            );

            const records = response?.data?.data;

            if (!Array.isArray(records)) {
                throw new Error(
                    'Format data kontak tidak valid.'
                );
            }

            setContacts(records);

        } catch (err) {

            setError(getErrorMessage(err));

        } finally {

            setLoading(false);

        }

    }, [canView]);

    useEffect(() => {
        loadContacts();
    }, [loadContacts]);

    const openEdit = (contact) => {

        if (!canManage) return;

        setEditingId(contact.id);

        setDraft({
            pic_name: contact.pic_name || '',
            phone: formatPhone(contact.phone),
            email: contact.email || '',
            is_active: Boolean(contact.is_active),
        });
    };

    const closeEdit = () => {
        setEditingId(null);
        setDraft(null);
    };

    const changeField = (event) => {

        const { name, value, checked, type } =
            event.target;

        setDraft((previous) => ({
            ...previous,
            [name]: type === 'checkbox'
                ? checked
                : value,
        }));
    };

    const saveContact = async (event) => {

        event.preventDefault();

        if (
            !canManage ||
            !editingId ||
            !draft ||
            savingId !== null
        ) {
            return;
        }

        setSavingId(editingId);

        try {

            const response = await api.put(
                `${ADMIN_ENDPOINT}/${editingId}`,
                {
                    pic_name: draft.pic_name.trim(),
                    phone: draft.phone.trim() || null,
                    email: draft.email.trim() || null,
                    is_active: draft.is_active,
                }
            );

            const updated = response?.data?.data;

            if (!updated || response?.data?.success !== true) {
                throw new Error(
                    'Kontak gagal diperbarui.'
                );
            }

            setContacts((previous) =>
                previous.map((contact) =>
                    contact.id === updated.id
                        ? updated
                        : contact
                )
            );

            closeEdit();

            await showSuccessAlert(
                'Berhasil',
                'Kontak layanan berhasil diperbarui.'
            );

        } catch (err) {

            await showErrorAlert(
                'Gagal',
                getErrorMessage(err)
            );

        } finally {

            setSavingId(null);

        }

    };

    const filtered = contacts.filter((contact) => {

        const keyword = search.trim().toLowerCase();

        const matchesSearch = [
            contact.service_label,
            contact.pic_name,
            contact.phone,
            contact.email,
        ]
            .join(' ')
            .toLowerCase()
            .includes(keyword);

        return (
            matchesSearch &&
            (
                group === 'all' ||
                contact.service_group === group
            )
        );

    });

    if (!canView) {

        return (
            <div className="alert alert-warning">
                Anda tidak memiliki izin melihat kontak layanan.
            </div>
        );

    }

    return (

        <div className="container-fluid px-0">

            <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">

                <div>

                    <h2 className="h5 fw-semibold mb-1">
                        Kontak &amp; PIC Layanan
                    </h2>

                    <p className="small text-muted mb-0">
                        Kelola nama PIC dan kontak resmi masing-masing layanan.
                    </p>

                </div>

                <button
                    type="button"
                    className="btn btn-outline-secondary btn-sm"
                    onClick={loadContacts}
                    disabled={loading || editingId !== null}
                >
                    <i className="bi bi-arrow-clockwise me-2" />
                    Perbarui
                </button>

            </div>

            <div className="row g-3 mb-4">

                {[
                    ['Total Kontak', contacts.length],
                    ['Kontak Aktif', contacts.filter(
                        (item) => item.is_active
                    ).length],
                    ['Kontak Nonaktif', contacts.filter(
                        (item) => !item.is_active
                    ).length],
                ].map(([label, total]) => (

                    <div className="col-md-4" key={label}>

                        <div className="border bg-white ui-radius-panel p-3">

                            <div className="small text-muted">
                                {label}
                            </div>

                            <div className="h4 fw-bold mt-2 mb-0">
                                {total}
                            </div>

                        </div>

                    </div>

                ))}

            </div>

            {error && (

                <div className="alert alert-danger">
                    {error}
                </div>

            )}

            {draft && (

                <div className="card border shadow-sm ui-radius-card mb-4">

                    <div className="card-body p-3 p-md-4">

                        <h6 className="fw-bold mb-1">
                            Edit Kontak Layanan
                        </h6>

                        <p className="small text-muted mb-3">

                            {contacts.find(
                                (item) => item.id === editingId
                            )?.service_label}

                        </p>

                        <form onSubmit={saveContact}>

                            <div className="row g-3">

                                <div className="col-md-4">

                                    <label
                                        htmlFor="contact-name"
                                        className="form-label fw-semibold"
                                    >
                                        Nama PIC *
                                    </label>

                                    <input
                                        id="contact-name"
                                        name="pic_name"
                                        className="form-control"
                                        value={draft.pic_name}
                                        onChange={changeField}
                                        maxLength={150}
                                        disabled={savingId !== null}
                                        required
                                    />

                                </div>

                                <div className="col-md-4">

                                    <label
                                        htmlFor="contact-phone"
                                        className="form-label fw-semibold"
                                    >
                                        Nomor WhatsApp
                                    </label>

                                    <input
                                        id="contact-phone"
                                        name="phone"
                                        type="tel"
                                        className="form-control"
                                        value={draft.phone}
                                        onChange={changeField}
                                        placeholder="08xxxxxxxxxx"
                                        maxLength={30}
                                        disabled={savingId !== null}
                                    />

                                </div>

                                <div className="col-md-4">

                                    <label
                                        htmlFor="contact-email"
                                        className="form-label fw-semibold"
                                    >
                                        Email Resmi
                                    </label>

                                    <input
                                        id="contact-email"
                                        name="email"
                                        type="email"
                                        className="form-control"
                                        value={draft.email}
                                        onChange={changeField}
                                        maxLength={255}
                                        disabled={savingId !== null}
                                    />

                                </div>

                                <div className="col-12">

                                    <div className="form-check">

                                        <input
                                            id="contact-active"
                                            type="checkbox"
                                            name="is_active"
                                            className="form-check-input"
                                            checked={draft.is_active}
                                            onChange={changeField}
                                            disabled={savingId !== null}
                                        />

                                        <label
                                            htmlFor="contact-active"
                                            className="form-check-label"
                                        >
                                            Tampilkan kontak kepada pengguna
                                        </label>

                                    </div>

                                    <div className="form-text">
                                        Kontak aktif wajib memiliki WhatsApp atau email.
                                    </div>

                                </div>

                            </div>

                            <div className="d-flex gap-2 mt-4">

                                <button
                                    type="submit"
                                    className="btn btn-danger btn-sm px-3"
                                    disabled={savingId !== null}
                                >

                                    {savingId !== null
                                        ? 'Menyimpan...'
                                        : 'Simpan Perubahan'}

                                </button>

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary btn-sm"
                                    onClick={closeEdit}
                                    disabled={savingId !== null}
                                >
                                    Batal
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}

            <div className="card border ui-radius-card shadow-sm">

                <div className="card-body p-3">

                    <div className="row g-2 mb-3">

                        <div className="col-md-8">

                            <input
                                className="form-control"
                                placeholder="Cari layanan, nama PIC, atau kontak..."
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                            />

                        </div>

                        <div className="col-md-4">

                            <select
                                className="form-select"
                                value={group}
                                onChange={(event) =>
                                    setGroup(event.target.value)
                                }
                            >

                                <option value="all">
                                    Semua Layanan
                                </option>

                                <option value="humas">
                                    HUMAS
                                </option>

                                <option value="sekpim">
                                    SEKPiM
                                </option>

                                <option value="directorate">
                                    Direktorat
                                </option>

                            </select>

                        </div>

                    </div>

                    <div className="table-responsive">

                        <table className="table table-hover align-middle mb-0">

                            <thead className="table-light">

                                <tr>
                                    <th>No.</th>
                                    <th>Layanan</th>
                                    <th>Nama PIC</th>
                                    <th>WhatsApp</th>
                                    <th>Email</th>
                                    <th>Status</th>
                                    <th>Aksi</th>
                                </tr>

                            </thead>

                            <tbody>

                                {loading ? (

                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="text-center py-4"
                                        >
                                            Memuat kontak layanan...
                                        </td>
                                    </tr>

                                ) : filtered.length === 0 ? (

                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="text-center text-muted py-4"
                                        >
                                            Tidak ada kontak ditemukan.
                                        </td>
                                    </tr>

                                ) : filtered.map((contact, index) => (

                                    <tr key={contact.id}>

                                        <td>{index + 1}</td>

                                        <td className="fw-semibold">
                                            {contact.service_label}
                                        </td>

                                        <td>{contact.pic_name}</td>

                                        <td>
                                            {formatPhone(contact.phone) || '-'}
                                        </td>

                                        <td className="text-break">
                                            {contact.email || '-'}
                                        </td>

                                        <td>

                                            <span className={
                                                contact.is_active
                                                    ? 'text-success small fw-semibold'
                                                    : 'text-muted small'
                                            }>

                                                {contact.is_active
                                                    ? 'Aktif'
                                                    : 'Nonaktif'}

                                            </span>

                                        </td>

                                        <td>

                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-primary"
                                                disabled={
                                                    !canManage ||
                                                    editingId !== null ||
                                                    savingId !== null
                                                }
                                                onClick={() =>
                                                    openEdit(contact)
                                                }
                                            >

                                                <i className="bi bi-pencil me-1" />

                                                Edit

                                            </button>

                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                </div>

            </div>

        </div>

    );
}
