import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, Crown, LockKeyhole, RotateCcw, ShieldCheck, UserRound, UserCog } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Spinner from '../components/ui/Spinner';
import SearchSelect from '../components/tasks/SearchSelect';

const SCOPES = [
  { key: 'admin', label: 'Admin', icon: UserCog },
  { key: 'member', label: 'Individual member', icon: UserRound },
];

const same = (a, b) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
const normalize = (p) =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [...v].sort()]).sort(([a], [b]) => a.localeCompare(b)));

function Switch({ checked, onChange, partial, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? (partial ? 'bg-zinc-500' : 'bg-zinc-900') : 'bg-zinc-200'
      }`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
    </button>
  );
}

function ActionChip({ label, active, onClick, disabled }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors ${
        active ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white text-zinc-500 ring-zinc-200 hover:text-zinc-900 hover:ring-zinc-300'
      }`}
    >
      {active && <Check className="h-3 w-3" />}
      {label}
    </button>
  );
}

export default function Permissions() {
  const [params, setParams] = useSearchParams();
  const memberId = params.get('member') || '';
  const [data, setData] = useState(null);
  const [scope, setScope] = useState('member');
  const [draft, setDraft] = useState({ admin: {}, team: {} });
  const [members, setMembers] = useState(null);
  const [memberResult, setMemberResult] = useState(null);
  const [memberDraft, setMemberDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [memberError, setMemberError] = useState('');
  const [memberListError, setMemberListError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const individual = scope === 'member' || Boolean(memberId);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    api.get('/permissions', { signal: controller.signal }).then((r) => {
      if (controller.signal.aborted) return;
      setData(r.data);
      setDraft(r.data.roles);
    }).catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err)); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const controller = new AbortController();
    setMemberListError('');
    api.get('/permissions/members', { signal: controller.signal })
      .then((r) => { if (!controller.signal.aborted) setMembers(r.data.members); })
      .catch((err) => { if (!controller.signal.aborted) setMemberListError(errorMessage(err)); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!individual || !memberId) return;
    const controller = new AbortController();
    setMemberError('');
    api.get(`/permissions/members/${encodeURIComponent(memberId)}`, { signal: controller.signal }).then((r) => {
      if (controller.signal.aborted) return;
      setMemberResult(r.data);
      setMemberDraft(r.data.overrides);
    }).catch((err) => { if (!controller.signal.aborted) setMemberError(errorMessage(err)); });
    return () => controller.abort();
  }, [individual, memberId, attempt]);

  const profile = memberResult?.member._id === memberId && memberResult.member;
  const role = individual ? profile?.role : scope;
  const baseline = data?.roles[role] || {};
  const perms = individual ? { ...baseline, ...memberDraft } : draft[role];
  const ready = Boolean(data && (!individual || profile));
  const dirty = ready && (individual ? !same(memberDraft, memberResult.overrides) : !same(perms, baseline));
  const modules = data?.catalog.flatMap((g) => g.modules) || [];
  const enabledCount = modules.filter((m) => perms[m.key]?.length).length;
  const label = individual ? profile?.name : role === 'admin' ? 'Admin' : 'Team';
  const selectableMembers = (members || []).filter((member) => scope === 'member' || member.role === 'admin');

  const setModule = (key, actions) => {
    if (individual) setMemberDraft((draft) => ({ ...draft, [key]: actions }));
    else setDraft((draft) => {
      const next = { ...draft[role] };
      if (actions.length) next[key] = actions;
      else delete next[key];
      return { ...draft, [role]: next };
    });
  };

  const useRoleModule = (key) => setMemberDraft(({ [key]: _removed, ...inherited }) => inherited);

  // Other actions are meaningless without View, so they pull View in / out with them.
  const toggleAction = (m, action) => {
    const current = perms[m.key] || [];
    const hasView = m.actions.some((a) => a.key === 'view');
    if (current.includes(action)) {
      setModule(m.key, action === 'view' ? [] : current.filter((a) => a !== action));
    } else {
      const next = [...current, action];
      if (hasView && !next.includes('view')) next.push('view');
      setModule(m.key, next);
    }
  };

  const toggleModule = (m) =>
    setModule(m.key, perms[m.key]?.length ? [] : m.actions.map((a) => a.key));

  const setAll = (on) => {
    const next = Object.fromEntries(modules.map((module) => [module.key, on ? module.actions.map((action) => action.key) : []]));
    if (individual) setMemberDraft(next);
    else setDraft((draft) => ({ ...draft, [role]: on ? next : {} }));
  };

  const discard = () => {
    if (individual) setMemberDraft(memberResult.overrides);
    else setDraft((draft) => ({ ...draft, [role]: baseline }));
  };

  const selectMember = (id) => {
    const nextId = id === 'all' ? '' : id;
    if (nextId === memberId) return;
    setMemberResult(null);
    setMemberDraft({});
    setMemberError('');
    setParams(nextId ? { member: nextId } : {});
  };

  const save = async () => {
    setSaving(true);
    try {
      if (individual) {
        const { data: saved } = await api.put(`/permissions/members/${encodeURIComponent(memberId)}`, { role, overrides: memberDraft });
        setMemberResult((current) => ({ ...current, overrides: saved.overrides }));
        setMemberDraft(saved.overrides);
      } else {
        const { data: saved } = await api.put(`/permissions/${role}`, { permissions: perms });
        setData((current) => ({ ...current, roles: { ...current.roles, [role]: saved.permissions } }));
        setDraft((draft) => ({ ...draft, [role]: saved.permissions }));
      }
      toast.success(`${label} permissions saved`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (error) return <Card className="space-y-3 p-5"><p role="alert" className="text-sm text-red-700">{error}</p><Button onClick={() => setAttempt((value) => value + 1)}>Retry</Button></Card>;
  if (!data) return <Spinner />;

  return (
    <div className="pb-24">
      <PageHeader
        title="Roles & Permissions"
        description="Set role defaults or customize access for an individual member."
      />

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit max-w-full flex-wrap rounded-xl bg-zinc-100 p-1">
          {SCOPES.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              disabled={saving}
              aria-pressed={scope === key}
              onClick={() => {
                if (key === scope) return;
                selectMember('all');
                setScope(key);
              }}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition-all ${
                scope === key ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-500 hover:text-zinc-900'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
              {key !== 'member' && !same(draft[key], data.roles[key]) && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
            </button>
          ))}
        </div>
        {ready && <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-zinc-500">{enabledCount} of {modules.length} configurable modules on</span>
          <Button variant="ghost" size="sm" disabled={saving} onClick={() => setAll(true)}>Allow all</Button>
          <Button variant="ghost" size="sm" disabled={saving} onClick={() => setAll(false)}>Clear all</Button>
          <Button variant="secondary" size="sm" icon={RotateCcw} disabled={saving} onClick={() => individual ? setMemberDraft({}) : setDraft((d) => ({ ...d, [role]: data.defaults[role] }))}>{individual ? 'Use role permissions' : 'Defaults'}</Button>
        </div>}
      </div>

      <Card className="mb-6 space-y-2 p-4">
        <div className="text-xs font-medium text-zinc-600">{scope === 'admin' ? 'Admin member' : 'Member'}</div>
        <SearchSelect width="w-full" disabled={saving || !members} options={selectableMembers.map((member) => ({
          value: member._id,
          label: `${member.name} · ${member.email} · ${member.role === 'admin' ? 'Admin' : 'Team'}${member.isActive ? '' : ' · Disabled'}`,
        }))} value={memberId || 'all'} onChange={selectMember} allLabel={scope === 'admin' ? 'Admin role defaults' : 'Select a member'} placeholder="Search name or email" />
        {profile && <p className="text-xs text-zinc-600">{role === 'admin' ? 'Admin' : 'Team'} role. Modules marked Custom apply to this member.</p>}
        {(memberListError || memberError) && <div className="flex items-center gap-2"><p role="alert" className="text-sm text-red-700">{memberListError || memberError}</p><Button size="sm" variant="secondary" onClick={() => setAttempt((value) => value + 1)}>Retry</Button></div>}
        {memberId && !profile && !memberError && <Spinner className="py-4!" />}
      </Card>

      <div className="mb-6 flex items-start gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-600">
        <Crown className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <p>
          <span className="font-medium text-zinc-900">Super Admin always has full access.</span> Dashboard access stays on for Clock In and Clock Out. Business summary cards have a separate setting.
        </p>
      </div>

      {ready && <div className="space-y-6">
        {data.catalog.map((group) => (
          <div key={group.group}>
            <h2 className="mb-2 px-1 text-[11px] font-medium uppercase tracking-wider text-zinc-400">{group.group}</h2>
            <Card className="divide-y divide-zinc-100">
              {group.group === 'Overview' && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div className="flex items-center gap-3">
                    <LockKeyhole aria-hidden="true" className="h-5 w-5 shrink-0 text-zinc-500" />
                    <div><div className="text-sm font-medium">Dashboard</div><div className="text-xs text-zinc-500">Clock In and Clock Out</div></div>
                  </div>
                  <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">View always on</span>
                </div>
              )}
              {group.modules.map((m) => {
                const current = perms[m.key] || [];
                const on = current.length > 0;
                return (
                  <div key={m.key} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Switch label={m.label} checked={on} partial={on && current.length < m.actions.length} onChange={() => toggleModule(m)} disabled={saving} />
                      <div className="min-w-0">
                        <div className={`text-sm font-medium ${on ? 'text-zinc-900' : 'text-zinc-500'}`}>{m.key === 'dashboard' ? 'Dashboard business summary' : m.label}</div>
                        <div className="truncate text-xs text-zinc-400">{m.description}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pl-12 md:pl-0">
                      {m.actions.map((a) => (
                        <ActionChip key={a.key} label={a.label} active={current.includes(a.key)} onClick={() => toggleAction(m, a.key)} disabled={saving} />
                      ))}
                      {individual && Object.hasOwn(memberDraft, m.key) && <button type="button" disabled={saving} title="Use role permissions for this module" onClick={() => useRoleModule(m.key)} className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:underline">Custom · Reset</button>}
                    </div>
                  </div>
                );
              })}
            </Card>
          </div>
        ))}
      </div>}

      {dirty && (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4 lg:pl-64">
          <div className="flex items-center gap-4 rounded-2xl bg-zinc-900 py-2.5 pl-5 pr-2.5 text-sm text-white shadow-2xl animate-pop-in">
            <ShieldCheck className="h-4 w-4 text-zinc-400" />
            <span>Unsaved changes for <b>{label}</b></span>
            <button onClick={discard} disabled={saving} className="rounded-lg px-3 py-1.5 text-zinc-300 hover:bg-white/10 hover:text-white">
              Discard
            </button>
            <Button onClick={save} loading={saving} className="!bg-white !text-zinc-900 hover:!bg-zinc-100">Save changes</Button>
          </div>
        </div>
      )}
    </div>
  );
}
