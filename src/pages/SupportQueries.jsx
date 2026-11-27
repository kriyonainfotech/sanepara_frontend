import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Link2, MessageCircle, Pencil, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../lib/api';
import { localToday } from '../lib/format';
import { isDone } from '../lib/taskConfig';
import PageHeader from '../components/PageHeader';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Spinner from '../components/ui/Spinner';
import { Field, Input, Select, Textarea } from '../components/ui/Field';

const categories = ['Complaint', 'Application Status', 'Document Request', 'Correction / Changes', 'Payment / Billing Query', 'Other'];
const answerFor = (query, pattern) => query.answers.find(({ question }) => pattern.test(question))?.answer;

function EditQuery({ query, onClose, onSaved }) {
  const [category, setCategory] = useState(query.category);
  const [email, setEmail] = useState(query.email || '');
  const [answers, setAnswers] = useState(query.answers);
  const [saving, setSaving] = useState(false);
  const close = () => { if (!saving) onClose(); };

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await api.put(`/support-queries/${query._id}`, { category, email, answers });
      toast.success(data.message);
      onSaved();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={close} title="Edit support query" size="lg" scroll footer={<>
      <Button variant="secondary" onClick={close} disabled={saving}>Cancel</Button>
      <Button type="submit" form="edit-support-query" loading={saving}>Save changes</Button>
    </>}>
      <form id="edit-support-query" onSubmit={save} className="space-y-4">
        <Field label="Request type" required>
          <Select value={category} onChange={(event) => setCategory(event.target.value)}>
            {categories.map((type) => <option key={type} value={type}>{type}</option>)}
          </Select>
        </Field>
        <Field label="Email"><Input type="email" maxLength={300} value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
        {answers.map(({ question, answer }, index) => (
          <Field key={index} label={question}>
            <Textarea rows={2} maxLength={3000} value={answer} onChange={(event) => {
              const value = event.target.value;
              setAnswers((current) => current.map((item, i) => i === index ? { ...item, answer: value } : item));
            }} />
          </Field>
        ))}
      </form>
    </Modal>
  );
}

function QueryDialog({ query, onClose, onAssigned }) {
  const [members, setMembers] = useState([]);
  const [services, setServices] = useState([]);
  const requestedService = answerFor(query, /^service type/i);
  const [form, setForm] = useState({
    title: [requestedService, query.category].filter(Boolean).join(' · ').slice(0, 200),
    assignedTo: '', serviceId: '', dueDate: localToday(), instruction: '',
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  useEffect(() => {
    if (query.task) return;
    const controller = new AbortController();
    api.get('/users', { params: { role: 'team', active: true }, signal: controller.signal })
      .then(({ data }) => setMembers(data.users))
      .catch((error) => { if (!controller.signal.aborted) toast.error(errorMessage(error)); });
    api.get('/support-queries/services', { signal: controller.signal })
      .then(({ data }) => setServices(data.services))
      .catch((error) => { if (!controller.signal.aborted) toast.error(errorMessage(error)); });
    return () => controller.abort();
  }, [query.task]);

  const assign = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await api.post(`/support-queries/${query._id}/assign`, form);
      toast.success('Support task assigned');
      onAssigned();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} title={query.category} size="lg" scroll footer={
      !query.task && <Button type="submit" form="assign-support-query" loading={saving} disabled={!form.assignedTo || !form.dueDate}>Assign task</Button>
    }>
      <dl className="space-y-3 rounded-xl bg-zinc-50 p-4 text-sm">
        {query.email && <div><dt className="font-medium">Email</dt><dd className="break-words text-zinc-600">{query.email}</dd></div>}
        {query.answers.map(({ question, answer }, index) => (
          <div key={index}><dt className="font-medium">{question}</dt><dd className="whitespace-pre-wrap break-words text-zinc-600">{answer}</dd></div>
        ))}
      </dl>
      {!query.task && (
        <form id="assign-support-query" onSubmit={assign} className="mt-5 grid gap-3 border-t border-zinc-200 pt-4 sm:grid-cols-2">
          <Field label="Service to review" className="sm:col-span-2">
            <Select value={form.serviceId} onChange={set('serviceId')}>
              <option value="">{requestedService ? `Use submitted service · ${requestedService}` : 'Select a service if applicable'}</option>
              {services.map((service) => <option key={service._id} value={service._id}>{service.name}</option>)}
            </Select>
          </Field>
          <Field label="Task title" required className="sm:col-span-2"><Input required maxLength={200} value={form.title} onChange={set('title')} /></Field>
          <Field label="Team member" required>
            <Select value={form.assignedTo} onChange={set('assignedTo')}>
              <option value="">Select member</option>
              {members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
            </Select>
          </Field>
          <Field label="Due date" required><Input type="date" min={localToday()} value={form.dueDate} onChange={set('dueDate')} /></Field>
          <Field label="What needs to be fixed?" className="sm:col-span-2"><Textarea rows={3} maxLength={2000} value={form.instruction} onChange={set('instruction')} /></Field>
        </form>
      )}
    </Modal>
  );
}

export default function SupportQueries() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [opening, setOpening] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [completing, setCompleting] = useState(null);
  const hasFilters = Boolean(search.trim() || status || category);
  const formLink = new URL('/support', window.location.origin).href;
  const refresh = () => setRevision((value) => value + 1);

  const complete = async (query) => {
    if (completing) return;
    setCompleting(query._id);
    try {
      await api.patch(`/tasks/${query.task._id}/status`, { status: 'Done' });
      toast.success('Support query completed');
      if (status === 'assigned' && page > 1 && data?.data.length === 1) setPage(page - 1);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCompleting(null);
    }
  };

  const remove = async () => {
    if (removing) return;
    setRemoving(true);
    try {
      const { data: result } = await api.delete(`/support-queries/${deleting._id}`);
      toast.success(result.message);
      setDeleting(null);
      if (page > 1 && data?.data.length === 1) setPage(page - 1);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemoving(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const load = () => api.get('/support-queries', { params: { page, search: search.trim(), status, category }, signal: controller.signal })
      .then(({ data: result }) => {
        if (controller.signal.aborted) return;
        if (page > result.pages) setPage(result.pages);
        else setData(result);
        setError('');
      })
      .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err)); });
    const start = setTimeout(load, search ? 250 : 0);
    const timer = setInterval(load, 30000);
    return () => { controller.abort(); clearTimeout(start); clearInterval(timer); };
  }, [page, revision, search, status, category]);

  return (
    <div>
      <PageHeader title="Support Queries" actions={<>
        <Button variant="secondary" icon={Link2} onClick={async () => {
          try {
            await navigator.clipboard.writeText(formLink);
            toast.success('Support form link copied');
          } catch {
            setShowLink(true);
          }
        }}>Copy form link</Button>
        <Button variant="secondary" onClick={refresh}>Refresh</Button>
      </>} />
      {showLink && <div className="mb-4">
        <Field label="Support form link"><Input readOnly value={formLink} onFocus={(event) => event.target.select()} /></Field>
      </div>}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 p-3">
          <div className="relative w-full sm:max-w-80">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" aria-hidden="true" />
            <Input aria-label="Search support queries" placeholder="Search name, mobile, service or details" className="pl-9"
              value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
          <div className="w-36"><Select title="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">All statuses</option><option value="new">New</option><option value="assigned">Assigned</option><option value="done">Done</option>
          </Select></div>
          <div className="w-48"><Select title="Filter by request type" value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>
            <option value="">All request types</option>
            {categories.map((type) => <option key={type} value={type}>{type}</option>)}
          </Select></div>
          {hasFilters && <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setStatus(''); setCategory(''); setPage(1); }}>Clear</Button>}
          {data?.total !== undefined && <span className="ml-auto text-xs text-zinc-500">{data.total} {data.total === 1 ? 'query' : 'queries'}</span>}
        </div>
        {error && <p role="alert" className="p-4 text-sm text-rose-700">{error}</p>}
        {!data ? !error && <Spinner /> : data.data.length === 0 ? (
          <EmptyState icon={MessageCircle} title={hasFilters ? 'No matching queries' : 'No support queries'} message={hasFilters ? 'Try a different search or filter.' : 'Client form submissions will appear here.'} />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {data.data.map((query) => {
              const done = isDone(query.task?.status);
              const service = query.task?.supportService || answerFor(query, /^service type/i);
              const customer = answerFor(query, /^(name|customer name|client name)\b/i);
              const details = answerFor(query, /^(request details|describe)/i);
              return (
                <li key={query._id} className={`grid gap-2 border-l-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 ${query.task ? 'border-l-transparent' : 'border-l-red-400'}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold">{customer || query.category}</h2>
                      <Badge tone={!query.task ? 'red' : done ? 'green' : 'blue'}>{!query.task ? 'New' : done ? 'Done' : query.task.status === 'Overdue' ? 'Overdue' : 'Assigned'}</Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-600">{[customer && query.category, service, details].filter(Boolean).join(' · ')}</p>
                    <div className="mt-0.5 text-xs text-zinc-500">
                      {new Date(query.submittedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                      {query.task?.assignedTo?.name && ` · ${query.task.assignedTo.name}`}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => setOpening(query)}>{query.task ? 'View' : 'View & assign'}</Button>
                    {query.task && !done && <Button size="sm" variant="secondary" icon={Check} loading={completing === query._id} disabled={Boolean(completing)} onClick={() => complete(query)}>Mark done</Button>}
                    <Button size="icon" variant="ghost" title="Edit query" aria-label="Edit query" onClick={() => setEditing(query)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="text-rose-700" title="Delete query" aria-label="Delete query" onClick={() => setDeleting(query)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {data?.pages > 1 && <div className="flex items-center justify-end gap-2 border-t border-zinc-100 p-3 text-sm">
          <Button size="icon" variant="ghost" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span>{page} / {data.pages}</span>
          <Button size="icon" variant="ghost" aria-label="Next page" disabled={page >= data.pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>}
      </Card>
      {opening && <QueryDialog key={opening._id} query={opening} onClose={() => setOpening(null)}
        onAssigned={() => { setOpening(null); refresh(); }} />}
      {editing && <EditQuery key={editing._id} query={editing} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); refresh(); }} />}
      <ConfirmDialog open={Boolean(deleting)} title="Delete support query?"
        message={deleting?.task ? 'This removes the query from Support Queries. The assigned task stays in My Tasks.' : 'This removes the query from Support Queries.'}
        loading={removing} onClose={() => { if (!removing) setDeleting(null); }} onConfirm={remove} />
    </div>
  );
}
