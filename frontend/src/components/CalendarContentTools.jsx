import { useEffect, useState } from 'react';
import api from '../api/axios';
import CalendarActivityPrivacyEditor from './CalendarActivityPrivacyEditor';
import { getStoredUser, hasPermission } from './ProtectedRoute';

const message = error => Object.values(error?.response?.data?.errors || {}).flat()[0]
    || error?.response?.data?.message || 'Permintaan gagal diproses.';
const empty = day => ({ title: '', event_date: day, event_end_date: day, all_day: true,
    start_time: '09:00', end_time: '10:00', requester_unit: '', pic_name: '',
    description: '', evidence_link: '' });

export default function CalendarContentTools({
    range,
    onEvents,
    selected,
    onClose,
    revision,
    createRequest,
    onCreateHandled,
}) {
    const actor = getStoredUser();
    const canView = hasPermission(actor, 'schedule.content.view');
    const canManage = hasPermission(actor, 'schedule.content.manage');
    const canExport = hasPermission(actor, 'schedule.export') || hasPermission(actor, 'schedule.content.export');
    const [form, setForm] = useState(null);
    const [editing, setEditing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [reload, setReload] = useState(0);
    const [exportDates, setExportDates] = useState(null);

    useEffect(() => {
        onEvents([]);
        if (!canView || !range) return;
        const controller = new AbortController();
        api.get('/calendar-content', { params: range, signal: controller.signal })
            .then(response => { onEvents(response.data.data || []); setError(''); })
            .catch(err => { if (err.code !== 'ERR_CANCELED') setError(message(err)); });
        return () => controller.abort();
    }, [canView, range, reload, revision, onEvents]);

    useEffect(() => {
        if (!selected || !canView) return;
        const controller = new AbortController();
        setBusy(true);
        setError('');
        api.get(`/calendar-content/${selected}`, { signal: controller.signal })
            .then(response => {
                const row = response.data.data;
                setForm({ ...row, start_time: row.start_time?.slice(0,5) || '09:00',
                    end_time: row.end_time?.slice(0,5) || '10:00' });
                setEditing(false);
            })
            .catch(err => { if (err.code !== 'ERR_CANCELED') { setForm(null); setError(message(err)); } })
            .finally(() => { if (!controller.signal.aborted) setBusy(false); });
        return () => controller.abort();
    }, [selected, canView]);

    /*
     * Create content through the unified
     * Tambah Kegiatan button.
     */

    useEffect(() => {
        if (!createRequest) return;

        if (canView && canManage) {
            setForm(empty(createRequest.day));
            setEditing(true);
            setError('');
            setExportDates(null);
            onClose();
        }

        onCreateHandled?.();

    }, [
        createRequest,
        canView,
        canManage,
        onCreateHandled,
        onClose,
    ]);

    /*
     * Clear private content state immediately
     * when viewing permission is unavailable.
     */

    useEffect(() => {
        if (!canView) {
            setForm(null);
            setEditing(false);
            onEvents([]);
        }
    }, [canView, onEvents]);

    const close = () => { setForm(null); setExportDates(null); setError(''); onClose(); };
    const change = (key, value) => setForm(old => ({ ...old, [key]: value }));
    const save = async event => {
        if (!canView || !canManage) {
            event.preventDefault();
            setError('Anda tidak memiliki izin mengelola konten.');
            return;
        }
        event.preventDefault();
        setBusy(true); setError('');
        try {
            const body = { ...form, start_time: form.all_day ? null : form.start_time,
                end_time: form.all_day ? null : form.end_time, evidence_link: form.evidence_link || null };
            if (form.id) await api.put(`/calendar-content/${form.id}`, body);
            else await api.post('/calendar-content', body);
            setReload(value => value + 1); close();
        } catch (err) { setError(message(err)); }
        finally { setBusy(false); }
    };
    const download = async event => {
        event.preventDefault();
        setBusy(true); setError('');
        try {
            const response = await api.get('/calendar/export', { params: exportDates, responseType: 'blob' });
            const url = URL.createObjectURL(response.data);
            const link = document.createElement('a');
            link.href = url;
            link.download = `Kalender_${exportDates.start}_sd_${exportDates.end}.xlsx`;
            document.body.appendChild(link); link.click(); link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            close();
        } catch (err) {
            if (err.response?.data instanceof Blob) {
                try { err.response.data = JSON.parse(await err.response.data.text()); } catch { /* Use fallback. */ }
            }
            setError(message(err));
        } finally { setBusy(false); }
    };
    const fields = [
        ['title','Judul','text',true], ['event_date','Tanggal Mulai','date',true],
        ['event_end_date','Tanggal Selesai','date',true], ['requester_unit','Penyelenggara','text',false],
        ['pic_name','PIC','text',false], ['evidence_link','Link Evidence','url',false],
    ];
    return <>

        {canExport && <button type="button" className="btn btn-outline-danger ui-radius-control" disabled={!range || busy}
            onClick={() => { setExportDates({ ...range }); setError(''); }}>Export Kalender</button>}
        {error && !form && !exportDates && <span role="alert" className="text-danger small">{error}</span>}
                {((canView && form) || (canExport && exportDates)) && <div className="modal d-block" role="dialog" aria-modal="true"
            aria-label={form ? 'Calendar of Content' : 'Export Kalender'} style={{ background: '#0008', zIndex: 1060 }}>
            <div className="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable"><div className="modal-content">
                <div className="modal-header"><h5 className="modal-title">{form ? 'Calendar of Content' : 'Export Kalender'}</h5>
                    <button type="button" className="btn-close" aria-label="Tutup" disabled={busy} onClick={close} /></div>
                <form onSubmit={form ? save : download} style={{ overflowY: 'auto' }}>
                    <div className="modal-body">
                        {error && <div role="alert" className="alert alert-danger">{error}</div>}
                        {form ? <>
                            <fieldset disabled={!editing || busy}><div className="row g-3">
                                {fields.map(([key,label,type,required]) => <div className={key === 'title' || key === 'evidence_link' ? 'col-12' : 'col-md-6'} key={key}>
                                    <label className="form-label" htmlFor={`content-${key}`}>{label}{required ? ' *' : ''}</label>
                                    <input id={`content-${key}`} className="form-control" type={type} required={required}
                                        maxLength={key === 'evidence_link' ? 2048 : type === 'text' ? 255 : undefined}
                                        min={key === 'event_end_date' ? form.event_date : undefined}
                                        value={form[key] || ''} onChange={e => change(key,e.target.value)} />
                                </div>)}
                                <div className="col-12 form-check ms-2"><input id="content-all-day" type="checkbox" className="form-check-input"
                                    checked={form.all_day} onChange={e => change('all_day',e.target.checked)} />
                                    <label htmlFor="content-all-day" className="form-check-label">Sepanjang Hari</label></div>
                                {!form.all_day && ['start_time','end_time'].map((key,i) => <div className="col-md-6" key={key}>
                                    <label htmlFor={`content-${key}`} className="form-label">{i ? 'Jam Selesai' : 'Jam Mulai'}</label>
                                    <input id={`content-${key}`} className="form-control" type="time" required value={form[key]}
                                        onChange={e => change(key,e.target.value)} /></div>)}
                                <div className="col-12"><label htmlFor="content-description" className="form-label">Deskripsi</label>
                                    <textarea id="content-description" className="form-control" rows={3} maxLength={5000}
                                        value={form.description || ''} onChange={e => change('description',e.target.value)} /></div>
                            </div></fieldset>
                            {!editing && form.id && canManage && (
                                <CalendarActivityPrivacyEditor
                                    type="content"
                                    id={form.id}
                                    onSaved={() => {
                                        close();
                                        setReload(value => value + 1);
                                    }}
                                />
                            )}

                            {!editing && /^https?:\/\//i.test(form.evidence_link || '') &&
                                <a className="btn btn-link mt-2" href={form.evidence_link} target="_blank" rel="noopener noreferrer">Buka Evidence</a>}
                        </> : <div className="row g-3">{['start','end'].map((key,i) => <div className="col-md-6" key={key}>
                            <label className="form-label" htmlFor={`export-${key}`}>{i ? 'Tanggal Selesai' : 'Tanggal Mulai'}</label>
                            <input id={`export-${key}`} type="date" required className="form-control" value={exportDates[key]}
                                min={i ? exportDates.start : undefined}
                                onChange={e => setExportDates(old => ({ ...old, [key]: e.target.value }))} /></div>)}</div>}
                    </div>
                    <div className="modal-footer">
                        <button type="button" className="btn btn-light" disabled={busy} onClick={close}>Tutup</button>
                        {form && !editing && canManage && <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
                        {(!form || editing) && <button type="submit" className="btn btn-danger" disabled={busy}>{busy ? 'Memproses...' : form ? 'Simpan' : 'Unduh Excel'}</button>}
                    </div>
                </form>
            </div></div>
        </div>}
    </>;
}
