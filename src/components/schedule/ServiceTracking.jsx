import { useEffect, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { shortDay } from '../../lib/format';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { Field, Select } from '../ui/Field';
import Progress from '../ui/Progress';
import Spinner from '../ui/Spinner';

export default function ServiceTracking() {
  const [service, setService] = useState('');
  const [step, setStep] = useState('');
  const [status, setStatus] = useState('pending');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [updatingTask, setUpdatingTask] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.get('/schedule/service-tracking', { params: service ? { service } : {}, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setResult(data); })
      .catch((err) => { if (!controller.signal.aborted) setError(errorMessage(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [service, refresh]);

  const assignments = result?.data || [];
  async function updateTaskStatus(work, status) {
    if (!work.taskId || updatingTask) return;
    setUpdatingTask(work.taskId);
    try {
      await api.patch(`/tasks/${work.taskId}/status`, { status });
      setResult((current) => current && ({
        ...current,
        data: current.data.map((assignment) => ({
          ...assignment,
          steps: assignment.steps.map((step) => step.taskId === work.taskId
            ? { ...step, status: status === 'Done' ? 'Completed' : 'Scheduled' }
            : step),
        })),
      }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUpdatingTask('');
    }
  }
  const steps = new Map(assignments.flatMap((item) => item.steps.map((work) => [work.key, work.title])));
  const rows = assignments.map((item) => ({
    ...item,
    next: item.steps.find((work) => work.status !== 'Completed'),
    done: item.steps.filter((work) => work.status === 'Completed').length,
  })).filter((item) =>
    (step ? item.steps.some((work) => work.key === step && work.status !== 'Completed')
      : status === 'all' || (status === 'pending' ? Boolean(item.next) : !item.next)));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Service" className="w-56">
          <Select value={service || result?.service || ''} disabled={!result?.services?.length} onChange={(e) => {
            setService(e.target.value);
            setStep('');
          }}>
            <option value="" disabled>Select service</option>
            {result?.services.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
          </Select>
        </Field>
        <Field label="Pending step" className="w-56">
          <Select value={step} disabled={loading || !steps.size} onChange={(e) => setStep(e.target.value)}>
            <option value="">Any step</option>
            {[...steps].map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </Select>
        </Field>
        <Field label="Progress" className="w-40">
          <Select value={step ? 'pending' : status} disabled={Boolean(step)} onChange={(e) => setStatus(e.target.value)}>
            <option value="pending">Pending</option>
            <option value="complete">Completed</option>
            <option value="all">All</option>
          </Select>
        </Field>
        <Button variant="secondary" icon={RefreshCw} disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Refresh</Button>
      </div>
      {loading ? <Spinner /> : error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : (
        <Card className="divide-y divide-zinc-100 overflow-hidden">
          <div className="bg-zinc-50 px-4 py-3 text-sm font-medium">
            {rows.length} {rows.length === 1 ? 'client assignment' : 'client assignments'}
          </div>
          {!rows.length && <p className="p-5 text-sm text-zinc-500">
            {result?.services.length ? 'No client assignments match this filter.' : 'Assign a service to a client to start tracking its steps.'}
          </p>}
          {rows.map((item) => (
            <details key={item._id} className="group">
              <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)] items-center gap-3 px-4 py-3 hover:bg-zinc-50 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem] [&::-webkit-details-marker]:hidden">
                <div className="flex min-w-0 items-center gap-2">
                  <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-open:rotate-90" />
                  <div className="min-w-0">
                    <div className="break-words text-sm font-medium">{item.customer.businessName}</div>
                    <div className="text-xs text-zinc-500">{[item.firmName, item.gstNumber, item.periodLabel].filter(Boolean).join(' · ')}</div>
                  </div>
                </div>
                <div className="text-sm">
                  {item.next ? (
                    <>
                      <span className="text-xs text-zinc-500">Next step</span>
                      <div className="font-medium">{item.next.title}</div>
                      <div className="text-xs text-zinc-500">
                        {[item.next.status, item.next.assignee, item.next.date && shortDay(item.next.date)].filter(Boolean).join(' · ')}
                      </div>
                    </>
                  ) : <Badge tone="green">All steps completed</Badge>}
                </div>
                <Progress done={item.done} total={item.steps.length} />
              </summary>
              <ol className="space-y-2 border-t border-zinc-100 bg-zinc-50 px-5 py-3">
                {item.steps.map((work, index) => (
                  <li key={work._id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{index + 1}. {work.title}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={work.status === 'Completed' ? 'green' : 'amber'}>{work.status}</Badge>
                      {work.taskId && (
                        <select
                          aria-label={`Task status for ${work.title}`}
                          className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-xs font-medium text-zinc-700 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-50"
                          value={work.status === 'Completed' ? 'Done' : 'Pending'}
                          disabled={Boolean(updatingTask)}
                          onChange={(event) => updateTaskStatus(work, event.target.value)}
                        >
                          <option value="Pending">Pending</option>
                          <option value="Done">Done</option>
                        </select>
                      )}
                      {(work.assignee || work.date) && <span className="text-xs text-zinc-500">
                        {[work.assignee, work.date && shortDay(work.date)].filter(Boolean).join(' · ')}
                      </span>}
                    </div>
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </Card>
      )}
    </div>
  );
}
