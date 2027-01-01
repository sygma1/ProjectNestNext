'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { api, ApiError, toQuery } from '@/lib/api';
import { useAuth, canManage } from '@/lib/auth';
import type { AlertRule, Incident, Paginated, Server } from '@/lib/types';
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination, Status } from '@/components/ui';

export default function AlertsPage() {
    const { user } = useAuth();
    const [rules, setRules] = useState<AlertRule[]>([]);
    const [incidents, setIncidents] = useState<Incident[]>([]);
    const [servers, setServers] = useState<Server[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [modal, setModal] = useState(false);
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
    const [form, setForm] = useState({ serverId: '', metric: 'CPU', threshold: '80', severity: 'Warning', enabled: true });
    const [search, setSearch] = useState('');

    const load = useCallback(async () => {
        setLoading(true); setError('');
        try {
            const [ruleResult, incidentResult, serverResult] = await Promise.all([
                api<Paginated<AlertRule>>(`/alerts?${toQuery({ page, limit: 10 })}`),
                api<Paginated<Incident>>('/incidents?page=1&limit=10'),
                api<Paginated<Server>>('/servers?page=1&limit=100'),
            ]);
            setRules(ruleResult.data); setMeta(ruleResult.meta); setIncidents(incidentResult.data); setServers(serverResult.data);
        } catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to load alerts.'); }
        finally { setLoading(false); }
    }, [page]);
    useEffect(() => {
        const timer = window.setTimeout(() => { void load(); }, 0);
        return () => window.clearTimeout(timer);
    }, [load]);


    async function submit(event: FormEvent) {
        event.preventDefault(); setSaving(true); setFormError('');
        try {
            await api('/alerts', { method: 'POST', body: JSON.stringify({ serverId: form.serverId, metric: form.metric, threshold: Number(form.threshold), severity: form.severity, enabled: form.enabled }) });
            setModal(false); await load();
        } catch (err) { setFormError(err instanceof ApiError ? err.message : 'Unable to create rule.'); }
        finally { setSaving(false); }
    }

    async function toggle(rule: AlertRule) {
        try { await api(`/alerts/${rule.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !rule.enabled }) }); await load(); }
        catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to update rule.'); }
    }

    async function remove(rule: AlertRule) {
        if (!window.confirm('Delete this rule? Rules with incident history cannot be deleted.')) return;
        try { await api(`/alerts/${rule.id}`, { method: 'DELETE' }); await load(); }
        catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to delete this rule.'); }
    }

    async function resolve(incident: Incident) {
        try { await api(`/incidents/${incident.id}/resolve`, { method: 'PATCH' }); await load(); }
        catch (err) { setError(err instanceof ApiError ? err.message : 'Unable to resolve incident.'); }
    }

    const manage = canManage(user?.role);
    const normalizedSearch = search.trim().toLowerCase();
    const filteredRules = rules.filter(rule =>
        `${rule.server?.name || ''} ${rule.server?.region || ''} ${rule.metric} ${rule.severity}`
            .toLowerCase()
            .includes(normalizedSearch),
    );
    const filteredIncidents = incidents.filter(incident =>
        `${incident.message} ${incident.severity}`
            .toLowerCase()
            .includes(normalizedSearch),
    );

    return <><PageHeader title="Alerts & incidents" description="Threshold rules and operational incident history" action={<div className="toolbar"><div className="toolbar"><Search size={16} color="#68766f" /><input className="search-input" aria-label="Search alerts and incidents" placeholder="Search alerts and incidents" value={search} onChange={e => setSearch(e.target.value)} /></div>{manage && <button className="button primary" onClick={() => setModal(true)}><Plus size={16} />Create rule</button>}</div>} />
        {loading ? <LoadingState /> : error ? <ErrorState message={error} onRetry={() => void load()} /> : <><div className="dashboard-grid"><Card><div className="card-header"><h2>Alert rules</h2><span className="status status-gray"><i />{filteredRules.length} rules</span></div>{filteredRules.length ? <div className="table-wrap"><table><thead><tr><th>Server</th><th>Metric</th><th>Threshold</th><th>Severity</th><th>Status</th>{manage && <th>Actions</th>}</tr></thead><tbody>{filteredRules.map(rule => <tr key={rule.id}><td>{rule.server ? `${rule.server.name} · ${rule.server.region}` : rule.serverId}</td><td>{rule.metric}</td><td>{rule.threshold}%</td><td><Status value={rule.severity} tone={rule.severity === 'Critical' ? 'red' : rule.severity === 'Warning' ? 'amber' : 'blue'} /></td><td><Status value={rule.enabled ? 'Enabled' : 'Disabled'} tone={rule.enabled ? 'green' : 'gray'} /></td>{manage && <td><div className="toolbar"><button className="button secondary" onClick={() => void toggle(rule)}>{rule.enabled ? 'Disable' : 'Enable'}</button><button className="icon-button" aria-label="Delete rule" onClick={() => void remove(rule)}>×</button></div></td>}</tr>)}</tbody></table></div> : <EmptyState title="No alert rules found" text="Adjust the search or create a new rule." />}<Pagination page={meta.page} totalPages={meta.totalPages} onPage={setPage} /></Card><Card><div className="card-header"><h2>Incident history</h2><span className="status status-gray"><i />{filteredIncidents.length} incidents</span></div>{filteredIncidents.length ? <div className="table-wrap"><table><thead><tr><th>Incident</th><th>Severity</th><th>State</th>{manage && <th>Action</th>}</tr></thead><tbody>{filteredIncidents.map(incident => <tr key={incident.id}><td className="table-name"><strong>{incident.message}</strong><span>{new Date(incident.triggeredAt).toLocaleString()}</span></td><td><Status value={incident.severity} tone={incident.severity === 'Critical' ? 'red' : incident.severity === 'Warning' ? 'amber' : 'blue'} /></td><td><Status value={incident.resolvedAt ? 'Resolved' : 'Open'} tone={incident.resolvedAt ? 'gray' : 'red'} /></td>{manage && <td>{!incident.resolvedAt ? <button className="button secondary" onClick={() => void resolve(incident)}>Resolve</button> : '-'}</td>}</tr>)}</tbody></table></div> : <EmptyState title="No incidents found" text="Adjust the search or wait for a threshold incident." />}</Card></div></>}
        {modal && <div className="modal-backdrop"><div className="modal" role="dialog" aria-modal="true"><div className="modal-header"><h2>Create alert rule</h2><button className="icon-button" aria-label="Close" onClick={() => setModal(false)}>×</button></div><form className="modal-body" onSubmit={submit}>{formError && <div className="form-alert" role="alert">{formError}</div>}<div className="form-grid"><label className="field">Server<select required value={form.serverId} onChange={e => setForm(v => ({ ...v, serverId: e.target.value }))}><option value="">Select server</option>{servers.map(server => <option key={server.id} value={server.id}>{server.name} · {server.region}</option>)}</select></label><label className="field">Metric<select value={form.metric} onChange={e => setForm(v => ({ ...v, metric: e.target.value }))}><option>CPU</option><option>RAM</option></select></label><label className="field">Threshold %<input type="number" min="0" max="100" required value={form.threshold} onChange={e => setForm(v => ({ ...v, threshold: e.target.value }))} /></label><label className="field">Severity<select value={form.severity} onChange={e => setForm(v => ({ ...v, severity: e.target.value }))}><option>Info</option><option>Warning</option><option>Critical</option></select></label></div><div className="form-actions"><button type="button" className="button secondary" onClick={() => setModal(false)}>Cancel</button><button className="button primary" disabled={saving}>{saving ? 'Saving...' : 'Create rule'}</button></div></form></div></div>}
    </>;
}
