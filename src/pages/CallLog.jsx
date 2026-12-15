import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Download, Eye, Pencil, Phone, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../components/PageHeader';
import SearchSelect from '../components/tasks/SearchSelect';
import Avatar from '../components/ui/Avatar';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import { Field, Input, Select, Textarea } from '../components/ui/Field';
import Modal from '../components/ui/Modal';
import Spinner from '../components/ui/Spinner';
import { api, errorMessage } from '../lib/api';
import { downloadCallLogPdf } from '../lib/callLogPdf';
import { longDay } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import './CallLog.css';

const timeZone = 'Asia/Kolkata';
const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const callDateFormat = new Intl.DateTimeFormat('en-IN', { timeZone, dateStyle: 'medium', timeStyle: 'short' });
const callDayFormat = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
const callTimeFormat = new Intl.DateTimeFormat('en-IN', { timeZone, timeStyle: 'short' });
const callInputTime = (date = new Date()) => `${callDayFormat.format(date)}T${timeFormat.format(date)}`;

function ClientOverview({ customer }) {
  return (
    <section aria-label="Client overview" className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-zinc-200 bg-brand-50 px-4 py-2.5 text-sm">
      <Link to={`/customers/${customer._id}`} className="inline-flex min-w-0 items-center gap-2 font-semibold text-zinc-900 hover:text-brand-700">
        <span aria-hidden="true"><Avatar name={customer.businessName} size="sm" /></span>
        <span className="min-w-0 break-words">{customer.businessName}</span>
        <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      </Link>
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-700">
        {customer.contactPerson && <span className="break-words">{customer.contactPerson}</span>}
        {customer.phone && <a href={`tel:+91${customer.phone}`} className="hover:underline">{customer.phone}</a>}
        {customer.email && <a href={`mailto:${customer.email}`} className="min-w-0 break-all hover:underline">{customer.email}</a>}
      </div>
    </section>
  );
}

function CallPicker({ choices, value, onChange, label, allLabel, placeholder, disabled }) {
  return (
    <div className="space-y-2" role="group" aria-label={label}>
      <div className="text-xs font-medium text-zinc-600">{label}</div>
      <SearchSelect
        options={choices.options || []}
        value={value || 'all'}
        onChange={(selected) => onChange(selected === 'all' ? '' : selected)}
        allLabel={allLabel}
        placeholder={placeholder}
        disabled={disabled || !choices.options}
        width="w-full"
      />
      {choices.error && <p role="alert" className="text-xs text-red-700">{choices.error} <button type="button" className="underline" onClick={choices.retry}>Retry</button></p>}
    </div>
  );
}

function CallFormModal({ call, initialCustomerId = '', clients, onClose, onSaved }) {
  const [customerId, setCustomerId] = useState(call ? call.customer || '' : initialCustomerId);
  const [customerName, setCustomerName] = useState(call && !call.customer ? call.customerName : '');
  const [direction, setDirection] = useState(call?.direction || 'outgoing');
  const [calledAt, setCalledAt] = useState(() => callInputTime(call ? new Date(call.calledAt) : undefined));
  const [notes, setNotes] = useState(call?.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const hasOriginalCustomer = Boolean(call?.customer && customerId === call.customer);
  const options = call?.customer && !clients.options?.some((client) => client.value === call.customer)
    ? [{ value: call.customer, label: call.customerName }, ...(clients.options || [])]
    : clients.options;
  const hasClient = customerId ? hasOriginalCustomer || options?.some((client) => client.value === customerId) : Boolean(customerName.trim());
  const close = () => { if (!saving) onClose(); };

  async function save(event) {
    event.preventDefault();
    if (saving || !hasClient || !notes.trim()) return;
    setError('');
    setSaving(true);
    try {
      const date = new Date(`${calledAt}:00+05:30`);
      if (Number.isNaN(date.getTime())) throw new Error('Enter a valid call date and time');
      const client = customerId ? { customer: customerId } : { customerName: customerName.trim() };
      const originalTime = call ? new Date(call.calledAt) : null;
      const payload = { ...client, direction, calledAt: originalTime && callInputTime(originalTime) === calledAt ? call.calledAt : date.toISOString(), notes };
      if (call) await api.put(`/call-logs/${call._id}`, { ...payload, updatedAt: call.updatedAt });
      else await api.post('/call-logs', payload);
      onSaved(customerId);
      toast.success(call ? 'Call updated' : 'Call logged');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={close} title={call ? 'Edit Call' : 'Add Call'} scroll footer={(
      <>
        <Button type="button" variant="secondary" onClick={close} disabled={saving}>Cancel</Button>
        <Button type="submit" form="call-form" loading={saving} disabled={!hasClient || !notes.trim()}>Save call</Button>
      </>
    )}>
      <form id="call-form" onSubmit={save} className="space-y-4" aria-label={call ? 'Edit call' : 'Add call'}>
        <CallPicker choices={{ ...clients, options }} value={customerId} onChange={setCustomerId} label="Existing client" allLabel="Select a client" placeholder="Search client or contact" disabled={saving} />
        {!customerId && (
          <Field label="Client name" required hint="Type the name here if the client is not in the dropdown.">
            <Input value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={200} required disabled={saving} placeholder="Enter client name" />
          </Field>
        )}
        <Field label="Direction">
          <Select value={direction} onChange={(event) => setDirection(event.target.value)} disabled={saving}>
            <option value="outgoing">Outgoing</option>
            <option value="incoming">Incoming</option>
          </Select>
        </Field>
        <Field label="Call date and time (IST)" required>
          <Input type="datetime-local" value={calledAt} onChange={(event) => setCalledAt(event.target.value)} required disabled={saving} />
        </Field>
        <Field label="Conversation notes" required>
          <Textarea noCapitalize value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} maxLength={3000} required disabled={saving} placeholder="What did you discuss or agree to?" />
        </Field>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </form>
    </Modal>
  );
}

function CallDirection({ direction }) {
  const outgoing = direction === 'outgoing';
  const Icon = outgoing ? ArrowUpRight : ArrowDownLeft;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${outgoing ? 'bg-brand-50 text-brand-700' : 'bg-emerald-50 text-emerald-800'}`}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />{outgoing ? 'Outgoing' : 'Incoming'}
    </span>
  );
}

function CallDetails({ call, client, onClose }) {
  const [customer, setCustomer] = useState(client);
  const [loading, setLoading] = useState(Boolean(call.customer && !client));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!call.customer || client) return;
    const controller = new AbortController();
    api.get(`/customers/${call.customer}`, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setCustomer(data.customer); })
      .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [call.customer, client]);

  return (
    <Modal open onClose={onClose} title="Call details" scroll footer={<Button type="button" variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-semibold">{call.customerName}</h3>
        <CallDirection direction={call.direction} />
      </div>
      <p className="mt-1 text-xs text-zinc-600"><time dateTime={call.calledAt}>{callDateFormat.format(new Date(call.calledAt))} IST</time> · Logged by {call.loggedByName}</p>
      {customer && <div className="mt-4 overflow-hidden rounded-lg"><ClientOverview customer={customer} /></div>}
      {loading && <p role="status" className="mt-4 text-xs text-zinc-600">Loading client details…</p>}
      {error && <p role="status" className="mt-4 text-xs text-zinc-600">{error}</p>}
      <section aria-labelledby="call-conversation" className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-4">
        <h3 id="call-conversation" className="text-xs font-semibold text-zinc-600">Conversation notes</h3>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-900">{call.notes}</p>
      </section>
    </Modal>
  );
}

function CallHistory({ calls, canManage, onAction }) {
  const days = new Map();
  for (const call of calls) {
    const day = callDayFormat.format(new Date(call.calledAt));
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(call);
  }
  return (
    <div aria-label="Call history">
      <div aria-hidden="true" className="call-log-column-headings border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-medium text-zinc-600">
        <span>Client</span><span>Direction</span><span>Time (IST)</span><span>Logged by</span><span className="text-right">Actions</span>
      </div>
      {[...days].map(([day, dailyCalls]) => (
        <section key={day} aria-labelledby={`calls-${day}`}>
          <h3 id={`calls-${day}`} className="bg-brand-50 px-4 py-1.5 text-xs font-semibold text-brand-700">{longDay(day)}</h3>
          <ul className="divide-y divide-zinc-100" role="list">
            {dailyCalls.map((call) => (
              <li key={call._id} className="call-log-row px-4 py-2 text-sm">
                <h4 className="call-log-client min-w-0 break-words font-medium">{call.customerName}</h4>
                <div className="call-log-direction"><CallDirection direction={call.direction} /></div>
                <time className="call-log-time whitespace-nowrap text-xs text-zinc-700" dateTime={call.calledAt}>
                  {callTimeFormat.format(new Date(call.calledAt))}<span className="call-log-time-zone"> IST</span>
                </time>
                <p className="call-log-logger min-w-0 break-words text-xs text-zinc-700"><span className="call-log-logger-prefix text-zinc-500">Logged by </span>{call.loggedByName}</p>
                <div className="call-log-actions flex justify-end gap-1">
                    <Button type="button" size="icon" variant="ghost" icon={Eye} aria-label={`View call with ${call.customerName}`} title="View" onClick={() => onAction('view', call)} />
                    {canManage(call) && (
                      <>
                        <Button type="button" size="icon" variant="ghost" icon={Pencil} aria-label={`Edit call with ${call.customerName}`} title="Edit" onClick={() => onAction('edit', call)} />
                        <Button type="button" size="icon" variant="ghost" icon={Trash2} className="text-red-600 hover:bg-red-50 hover:text-red-700" aria-label={`Delete call with ${call.customerName}`} title="Delete" onClick={() => onAction('delete', call)} />
                      </>
                    )}
                    <Button type="button" size="icon" variant="ghost" icon={Download} aria-label={`Download PDF for call with ${call.customerName}`} title="Download PDF" onClick={() => onAction('download', call)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function CallWorkspace({ customerId, from, to, loggedBy, clients, onChanged }) {
  const { user, isSuperAdmin } = useAuth();
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const selected = dialog?.call;
  const canManage = (call) => Boolean(call && (isSuperAdmin || call.loggedBy === user?._id));

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.get('/call-logs', { params: { customer: customerId || undefined, from: from || undefined, to: to || undefined, loggedBy: loggedBy || undefined, page }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setResult(data); })
      .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [customerId, from, to, loggedBy, page, revision]);

  const refresh = () => {
    setPage(1);
    setRevision((value) => value + 1);
  };

  async function deleteCall() {
    if (!canManage(selected) || deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/call-logs/${selected._id}`);
      setDialog(null);
      onChanged();
      toast.success('Call deleted');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  function callAction(mode, call) {
    if (mode === 'download') {
      downloadCallLogPdf([call], `call-${call._id}.pdf`, 'Call details').catch((err) => toast.error(errorMessage(err)));
      return;
    }
    setDialog({ mode, call });
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5">
        <h2 className="text-sm font-semibold">{user?.role === 'team' ? 'My call history' : customerId ? 'Client call history' : 'Team call history'}</h2>
      </div>
      {loading && <div role="status" aria-label="Loading calls"><Spinner /></div>}
      {!loading && error && (
        <div className="space-y-3 p-5">
          <p role="alert" className="text-sm text-red-700">{error}</p>
          <Button variant="secondary" onClick={refresh}>Try again</Button>
        </div>
      )}
      {!loading && !error && result && (
        result.calls.length ? <CallHistory calls={result.calls} canManage={canManage} onAction={callAction} /> : <EmptyState icon={Phone} title="No calls logged yet" />
      )}
      {dialog?.mode === 'view' && (
        <CallDetails
          call={selected}
          client={result?.customer?._id === selected.customer ? result.customer : null}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.mode === 'edit' && (
        <CallFormModal call={selected} clients={clients} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); onChanged(); }} />
      )}
      {dialog?.mode === 'delete' && (
        <ConfirmDialog
          open
          title="Delete call?"
          message={`Delete the call logged for ${selected.customerName}?`}
          onClose={() => { if (!deleting) setDialog(null); }}
          onConfirm={deleteCall}
          loading={deleting}
        />
      )}
      {result && !error && (
        <nav aria-label="Call history pagination" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-b-xl border-t border-zinc-100 bg-zinc-50 px-4 py-2">
          <span className="text-xs text-zinc-600">{result.total} {result.total === 1 ? 'call' : 'calls'}</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" icon={ChevronLeft} disabled={loading || result.page === 1} onClick={() => setPage(result.page - 1)}>Previous</Button>
            <span aria-live="polite" className="px-1 text-xs font-medium tabular-nums text-zinc-700">Page {result.page} of {result.pages}</span>
            <Button type="button" variant="secondary" size="sm" className="flex-row-reverse" icon={ChevronRight} disabled={loading || result.page >= result.pages} onClick={() => setPage(result.page + 1)}>Next</Button>
          </div>
        </nav>
      )}
    </>
  );
}

export default function CallLog() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const customerId = params.get('customer') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const ownCallsOnly = user?.role === 'team';
  const loggedBy = ownCallsOnly ? '' : params.get('loggedBy') || '';
  const [options, setOptions] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [memberOptions, setMemberOptions] = useState(null);
  const [memberError, setMemberError] = useState('');
  const [memberAttempt, setMemberAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    api.get('/customers/options', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setOptions(data.data.map((client) => ({
          value: client._id,
          label: [client.businessName, client.contactPerson].filter(Boolean).join(' · '),
        })));
      })
      .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err)); });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (ownCallsOnly) return;
    const controller = new AbortController();
    setMemberError('');
    api.get('/call-logs/members', { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setMemberOptions(data.members.map(({ _id, name }) => ({ value: _id, label: name })));
      })
      .catch((err) => { if (!controller.signal.aborted) setMemberError(errorMessage(err)); });
    return () => controller.abort();
  }, [memberAttempt, historyVersion, ownCallsOnly]);

  const clients = { options, error, retry: () => setAttempt((value) => value + 1) };
  const members = { options: memberOptions, error: memberError, retry: () => setMemberAttempt((value) => value + 1) };
  const setFilters = (filters) => setParams(Object.fromEntries(Object.entries(filters).filter(([, value]) => value)));
  const currentFilters = { customer: customerId, from, to, loggedBy };
  const changeFilter = (key, value) => setFilters({ ...currentFilters, [key]: value });
  const hasFilters = Object.values(currentFilters).some(Boolean);
  const historyChanged = () => setHistoryVersion((value) => value + 1);
  const callSaved = (id) => {
    setAdding(false);
    if (id !== customerId) changeFilter('customer', id);
    historyChanged();
  };

  async function exportHistory() {
    setExporting(true);
    try {
      const { data } = await api.get('/call-logs/export', {
        params: { customer: customerId || undefined, from: from || undefined, to: to || undefined, loggedBy: loggedBy || undefined },
      });
      await downloadCallLogPdf(data.calls, 'call-log.pdf');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="call-log-page">
      <PageHeader title="Call Log" actions={(
        <>
          <Button type="button" variant="secondary" icon={Download} loading={exporting} onClick={exportHistory}>Export PDF</Button>
          <Button type="button" icon={Plus} onClick={() => setAdding(true)}>Add Call</Button>
        </>
      )} />
      <Card className="min-w-0">
        <div role="group" aria-label="Call history filters" className="call-log-filters border-b border-zinc-100 px-4 py-3">
          <div className="call-log-client-filter">
            <CallPicker choices={clients} value={customerId} onChange={(customer) => changeFilter('customer', customer)} label="Client" allLabel="All clients" placeholder="Search client or contact" />
          </div>
          {!ownCallsOnly && (
            <div className="call-log-member-filter">
              <CallPicker choices={members} value={loggedBy} onChange={(member) => changeFilter('loggedBy', member)} label="Logged by" allLabel="All members" placeholder="Search team members" />
            </div>
          )}
          <Field label="From date" className="call-log-date-filter">
            <Input type="date" value={from} max={to || undefined} onChange={(event) => changeFilter('from', event.target.value)} />
          </Field>
          <Field label="To date" className="call-log-date-filter">
            <Input type="date" value={to} min={from || undefined} onChange={(event) => changeFilter('to', event.target.value)} />
          </Field>
          {hasFilters && <Button type="button" variant="ghost" onClick={() => setFilters({})}>Clear filters</Button>}
        </div>
        <CallWorkspace key={`${customerId}:${from}:${to}:${loggedBy}:${historyVersion}`} customerId={customerId} from={from} to={to} loggedBy={loggedBy} clients={clients} onChanged={historyChanged} />
      </Card>
      {adding && (
        <CallFormModal
          initialCustomerId={options?.some((client) => client.value === customerId) ? customerId : ''}
          clients={clients}
          onClose={() => setAdding(false)}
          onSaved={callSaved}
        />
      )}
    </div>
  );
}
