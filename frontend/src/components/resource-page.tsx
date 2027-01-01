'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Plus, Search, Trash2, Pencil } from 'lucide-react';
import { api, ApiError, toQuery } from '@/lib/api';
import { useAuth, canManage, isAdmin } from '@/lib/auth';
import type { Paginated } from '@/lib/types';
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination, Status } from './ui';

export interface ResourceField {
    key: string;
    label: string;
    type?: 'text' | 'number' | 'select' | 'multi-select';
    required?: boolean;
    options?: { value: string; label: string }[];
    optionsEndpoint?: string;
    optionValue?: string;
    optionLabel?: string;
    optionLabelFallback?: string;
    createOnly?: boolean;
    editOnly?: boolean;
    adminOnly?: boolean;
    hideFromList?: boolean;
    relationKey?: string;
    relationLabel?: string;
    relationLabelFallback?: string;
}

interface ResourcePageProps {
    title: string;
    description: string;
    endpoint: string;
    fields: ResourceField[];
    nameKey: string;
    searchPlaceholder?: string;
    allowCreate?: boolean;
    allowEdit?: boolean;
    allowDelete?: boolean;
    displayStatus?: boolean;
}

export function ResourcePage(props: ResourcePageProps) {
    const { user } = useAuth();
    const [rows, setRows] = useState<Record<string, unknown>[]>([]);
    const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modal, setModal] = useState(false);
    const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
    const [form, setForm] = useState<Record<string, unknown>>({});
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');
    const [dynamicOptions, setDynamicOptions] = useState<Record<string, { value: string; label: string }[]>>({});
    const [optionsError, setOptionsError] = useState('');

    const load = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const result = await api<Paginated<Record<string, unknown>>>(`${props.endpoint}?${toQuery({ page, limit: 10, search })}`);
            setRows(result.data); setMeta(result.meta);
        } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to load this resource.'); }
        finally { setLoading(false); }
    }, [page, props.endpoint, search]);

    useEffect(() => {
        const timer = window.setTimeout(() => { void load(); }, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    const fieldsKey = JSON.stringify(props.fields);
    useEffect(() => {
        const fields = JSON.parse(fieldsKey) as ResourceField[];
        const endpoints = [...new Set(fields.filter(field => field.optionsEndpoint).map(field => field.optionsEndpoint!))];
        void Promise.resolve().then(() => setOptionsError(''));
        void Promise.all(endpoints.map(async endpoint => {
            const result = await api<Paginated<Record<string, unknown>>>(`${endpoint}?${toQuery({ page: 1, limit: 100 })}`);
            const endpointFields = fields.filter(field => field.optionsEndpoint === endpoint);
            setDynamicOptions(current => {
                const next = { ...current };
                endpointFields.forEach(field => {
                    next[field.key] = result.data.map(row => ({
                        value: String(row[field.optionValue || 'id'] ?? ''),
                        label: String(row[field.optionLabel || 'name'] ?? row[field.optionLabelFallback || ''] ?? ''),
                    })).filter(option => option.value);
                });
                return next;
            });
        })).catch(err => {
            setOptionsError(err instanceof ApiError ? err.message : 'Unable to load form options.');
            setDynamicOptions(current => {
                const next = { ...current };
                fields.filter(field => field.optionsEndpoint).forEach(field => { next[field.key] = []; });
                return next;
            });
        });
    }, [fieldsKey]);

    function openCreate() {
        const initial: Record<string, unknown> = {};
        props.fields.filter(field => !field.editOnly && (!field.adminOnly || isAdmin(user?.role))).forEach(field => {
            initial[field.key] = field.type === 'number' ? 0 : field.type === 'multi-select' ? [] : '';
        });
        setEditing(null); setForm(initial); setFormError(''); setModal(true);
    }

    function openEdit(row: Record<string, unknown>) {
        const initial: Record<string, unknown> = {};
        props.fields.filter(field => !field.createOnly && (!field.adminOnly || isAdmin(user?.role))).forEach(field => {
            initial[field.key] = row[field.key] ?? (field.type === 'multi-select' ? [] : '');
        });
        setEditing(row); setForm(initial); setFormError(''); setModal(true);
    }

    async function submit(event: FormEvent) {
        event.preventDefault(); setSaving(true); setFormError('');
        const payload: Record<string, unknown> = {};
        props.fields.filter(field => !field.createOnly && !field.editOnly || editing ? !field.createOnly : !field.editOnly).forEach(field => {
            const value = form[field.key];
            if (value !== '' && value !== undefined && value !== null) payload[field.key] = field.type === 'number' ? Number(value) : value;
        });
        try {
            if (editing) await api(`${props.endpoint}/${String(editing.id)}`, { method: 'PATCH', body: JSON.stringify(payload) });
            else await api(props.endpoint, { method: 'POST', body: JSON.stringify(payload) });
            setModal(false); await load();
        } catch (err) { setFormError(err instanceof ApiError ? err.message : 'Unable to save.'); }
        finally { setSaving(false); }
    }

    async function remove(row: Record<string, unknown>) {
        if (!window.confirm(`Delete ${String(row[props.nameKey] || 'this record')}?`)) return;
        try { await api(`${props.endpoint}/${String(row.id)}`, { method: 'DELETE' }); await load(); }
        catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to delete this record.'); }
    }

    const manage = props.allowCreate !== false && canManage(user?.role);
    const edit = props.allowEdit !== false && canManage(user?.role);
    const removeAllowed = props.allowDelete !== false && isAdmin(user?.role);
    const visibleFields = props.fields.filter(field => !field.hideFromList && (!field.adminOnly || isAdmin(user?.role)));

    function listValue(row: Record<string, unknown>, field: ResourceField) {
        if (field.relationKey) {
            const relation = row[field.relationKey] as Record<string, unknown> | null;
            return String(relation?.[field.relationLabel || 'name'] ?? relation?.[field.relationLabelFallback || ''] ?? row[field.key] ?? '-');
        }
        return String(row[field.key] ?? '-');
    }

    return <><PageHeader title={props.title} description={props.description} action={manage && <button className="button primary" onClick={openCreate}><Plus size={16} />Add {props.title.replace(/s$/, '')}</button>} />
        <Card><div className="card-header"><div className="toolbar"><Search size={16} color="#68766f" /><input className="search-input" aria-label={`Search ${props.title}`} placeholder={props.searchPlaceholder || `Search ${props.title.toLowerCase()}`} value={search} onChange={e => { setPage(1); setSearch(e.target.value); }} /></div><span className="status status-gray"><i />{meta.total} records</span></div>
            {loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={() => void load()} /> : rows.length === 0 ? <EmptyState title={`No ${props.title.toLowerCase()} found`} text="Adjust the search or add a new record." /> : <><div className="table-wrap"><table><thead><tr>{visibleFields.map(field => <th key={field.key}>{field.label}</th>)}{(edit || removeAllowed) && <th>Actions</th>}</tr></thead><tbody>{rows.map(row => <tr key={String(row.id)}>{visibleFields.map(field => <td key={field.key}>{props.displayStatus && field.key === 'status' ? <Status value={String(row[field.key] || '')} /> : <span>{listValue(row, field)}</span>}</td>)}{(edit || removeAllowed) && <td><div className="toolbar">{edit && <button className="icon-button" aria-label="Edit record" onClick={() => openEdit(row)}><Pencil size={16} /></button>}{removeAllowed && <button className="icon-button" aria-label="Delete record" onClick={() => void remove(row)}><Trash2 size={16} /></button>}</div></td>}</tr>)}</tbody></table></div><Pagination page={meta.page} totalPages={meta.totalPages} onPage={setPage} /></>}
        </Card>
        {modal && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setModal(false); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="resource-modal-title"><div className="modal-header"><h2 id="resource-modal-title">{editing ? 'Edit' : 'Create'} {props.title.replace(/s$/, '')}</h2><button className="icon-button" aria-label="Close" onClick={() => setModal(false)}>×</button></div><form className="modal-body" onSubmit={submit}>{(formError || optionsError) && <div className="form-alert" role="alert">{formError || optionsError}</div>}<div className="form-grid">{props.fields.filter(field => (!field.adminOnly || isAdmin(user?.role)) && (editing ? !field.createOnly : !field.editOnly)).map(field => <label className="field" key={field.key}>{field.label}{field.type === 'multi-select' ? <div className="multi-select">{(field.optionsEndpoint ? dynamicOptions[field.key] : field.options)?.map(option => <label key={option.value}><input type="checkbox" checked={(form[field.key] as string[] || []).includes(option.value)} onChange={e => { const selected = (form[field.key] as string[] || []); setForm(v => ({ ...v, [field.key]: e.target.checked ? [...selected, option.value] : selected.filter(value => value !== option.value) })); }} />{option.label}</label>)}</div> : field.type === 'select' ? <select required={field.required} value={String(form[field.key] ?? '')} onChange={e => setForm(v => ({ ...v, [field.key]: e.target.value }))}><option value="">Select {field.label.toLowerCase()}</option>{(field.optionsEndpoint ? dynamicOptions[field.key] : field.options)?.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : <input required={field.required} type={field.type === 'number' ? 'number' : 'text'} value={String(form[field.key] ?? '')} onChange={e => setForm(v => ({ ...v, [field.key]: e.target.value }))} />}</label>)}</div><div className="form-actions"><button type="button" className="button secondary" onClick={() => setModal(false)}>Cancel</button><button className="button primary" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button></div></form></div></div>}
    </>;
}
