import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, FileCheck2, FileClock, MessageCircle, Phone, Search, Users } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatMoney, localToday, shiftMonth, shortDay } from '../lib/format';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Tabs from '../components/ui/Tabs';
import Spinner from '../components/ui/Spinner';
import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/ui/EmptyState';
import Progress from '../components/ui/Progress';
import Modal from '../components/ui/Modal';
import SearchSelect from '../components/tasks/SearchSelect';
import { Field, Input } from '../components/ui/Field';

const isMonth = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '');
const lastMonth = () => shiftMonth(localToday(), -1).slice(0, 7);
const moveMonth = (m, n) => shiftMonth(`${m}-01`, n).slice(0, 7);

const RETURN_LABEL = { gstr1: 'GSTR-1', gstr3b: 'GSTR-3B' };

function CustomerWhatsApp({ customer }) {
  let number = (customer.phone || '').replace(/\D/g, '');
  if (number.length === 11 && number.startsWith('0')) number = number.slice(1);
  if (number.length === 10) number = `91${number}`;
  if (!/^[1-9]\d{10,14}$/.test(number)) return null;
  const label = `Open WhatsApp chat with ${customer.businessName}`;
  return (
    <a href={`https://wa.me/${number}`} target="_blank" rel="noopener noreferrer" title={label} aria-label={label}
      className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100">
      <MessageCircle className="h-[19px] w-[19px]" aria-hidden="true" />
      <Phone className="absolute h-2.5 w-2.5" aria-hidden="true" />
    </a>
  );
}

// Status and acknowledgement for one return.
function ReturnCell({ row, kind, today, canManage, onMarkReturn, onOpenDateModal, isBusy }) {
  const r = row[kind];
  if (!r || r.status === 'na') return <span className="text-xs text-zinc-400">Not applicable</span>;
  const openArn = () => onOpenDateModal({
    filingId: row.filingId,
    customerName: row.customer.businessName,
    gstNumber: row.gstNumber,
    period: row.period,
    kind,
    date: r.filedOn || today,
    arn: r.arn || '',
  });

  if (r.status === 'filed') {
    const late = r.filedOn && r.dueOn && r.filedOn > r.dueOn;
    return (
      <div className="space-y-1">
        <Badge tone="green" className="inline-flex items-center gap-1 font-semibold">
          <CheckCircle2 className="h-3 w-3" /> Done
        </Badge>
        {r.arn && <div className="text-xs text-zinc-700">ARN <span className="font-mono">{r.arn}</span></div>}
        {r.filedOn && (
          <div className={`text-[11px] ${late ? 'font-medium text-amber-600' : 'text-zinc-500'}`}>
            on {shortDay(r.filedOn)}{late && ' (late)'}
          </div>
        )}
        {canManage && (
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <button
              type="button"
              disabled={isBusy}
              onClick={openArn}
              className="cursor-pointer underline hover:text-zinc-800 disabled:opacity-50"
            >
              {r.arn ? 'Edit ARN / date' : 'Add ARN'}
            </button>
            <span>·</span>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onMarkReturn(row.filingId, row.period, kind, 'pending')}
              className="cursor-pointer underline hover:text-rose-600 disabled:opacity-50"
            >
              Undo
            </button>
          </div>
        )}
      </div>
    );
  }

  const overdue = r.dueOn && r.dueOn < today;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={overdue ? 'red' : 'amber'}>
          {overdue ? 'Overdue' : 'Pending'}
        </Badge>
        {canManage && (
          <Button
            size="xs"
            variant="secondary"
            disabled={isBusy}
            onClick={openArn}
            className="!px-2 !py-0.5 !text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 inline-flex items-center gap-1 shadow-xs"
            title={`Enter ${RETURN_LABEL[kind]} ARN`}
          >
            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
            <span>Add ARN</span>
          </Button>
        )}
      </div>
      <div className="text-[11px] text-zinc-500">
        {[r.member?.name, r.dueOn && `due ${shortDay(r.dueOn)}`].filter(Boolean).join(' · ')}
        {r.fromWork && <span className="text-zinc-400"> · whole work</span>}
      </div>
    </div>
  );
}

function WorkCell({ row }) {
  if (!row.work) return <span className="text-xs text-zinc-400">—</span>;
  return <Progress done={row.work.steps.completed} total={row.work.steps.total} className="w-28" />;
}

function BillingCell({ row, onBill }) {
  if (row.billing) {
    return (
      <div className="space-y-1 text-xs">
        <Badge tone="green">Billed {formatMoney(row.billing.amount)}</Badge>
        {row.billing.balance > 0 && <div className="text-rose-700">{formatMoney(row.billing.balance)} due</div>}
      </div>
    );
  }
  if (!row.done || row.billing !== null) return <span className="text-xs text-zinc-400">—</span>;
  return (
    <div className="space-y-1">
      <Badge tone="amber">No linked sale</Badge>
      {onBill && <div><Button type="button" size="sm" variant="secondary" onClick={() => onBill(row)}>Add filing fee</Button></div>}
    </div>
  );
}

function FilingFeeDialog({ row, onClose, onSaved }) {
  const [fee, setFee] = useState(row.monthlyFilingFee ?? '');
  const [date, setDate] = useState(localToday());
  const [saving, setSaving] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await api.post(`/gst-filing/${row.filingId}/bill-period`, {
        period: row.period, professionalFee: Number(fee), saleDate: date,
      });
      toast.success(data.message);
      onSaved();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
      if (error.response?.status === 409) onSaved();
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open title="Add filing fee" description={[row.customer.businessName, row.gstNumber, row.periodLabel].filter(Boolean).join(' · ')}
      onClose={() => { if (!saving) onClose(); }} footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="filing-fee" loading={saving}>Create Sale</Button>
        </>
      }>
      <form id="filing-fee" onSubmit={submit} className="space-y-3">
        <Field label="Professional fee (₹)" required>
          <Input type="number" required min="0.01" step="0.01" autoFocus value={fee} onChange={(e) => setFee(e.target.value)} />
        </Field>
        <Field label="Sale date" required>
          <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <p className="text-xs text-zinc-500">If you already entered a sale manually for this GSTIN and period, check it in Sales before creating another.</p>
      </form>
    </Modal>
  );
}

export default function GstReturns() {
  const { can } = useAuth();
  const canManage = can('gst_filing', 'manage');
  const showBilling = can('sales', 'view') || can('sales', 'create');
  const today = localToday();
  const [params, setParams] = useSearchParams();
  const month = isMonth(params.get('month')) ? params.get('month') : lastMonth();
  const [status, setStatus] = useState('all');
  const [member, setMember] = useState('all');
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [dateModal, setDateModal] = useState(null);
  const [billingRow, setBillingRow] = useState(null);
  const openBilling = can('sales', 'create') ? setBillingRow : undefined;

  useEffect(() => {
    api.get('/users', { params: { active: true } })
      .then((r) => setMembers(r.data.users))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(() => {
    api.get('/gst-filing/tracker', {
      params: { month, status, ...(member !== 'all' && { member }), ...(q && { search: q }) },
    })
      .then((r) => setData(r.data))
      .catch((e) => {
        toast.error(errorMessage(e));
        setData({ data: [], stats: null });
      });
  }, [month, status, member, q]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkReturn = async (filingId, period, kind, returnStatus, filedOn, arn) => {
    const key = `${filingId}:${kind}`;
    setBusyKey(key);
    try {
      const endpoint = returnStatus === 'filed' ? 'return-arn' : 'mark-return';
      const { data: result } = await api.post(`/gst-filing/${filingId}/${endpoint}`, {
        period,
        kind,
        status: returnStatus,
        filedOn,
        arn,
      });
      toast.success(returnStatus === 'filed' ? `${RETURN_LABEL[kind]} ARN saved` : `${RETURN_LABEL[kind]} set to Pending`);
      if (result.autoBill?.saleNo) toast.success(`Filing fee added to sale ${result.autoBill.saleNo}`);
      if (result.autoBill?.needsReview) toast.error('ARN saved. Review the filing fee in Needs Billing.');
      load();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  };

  const goMonth = (m) => setParams(m === lastMonth() ? {} : { month: m });
  const s = data?.stats;

  return (
    <div>
      <PageHeader
        title="GST Return Tracker"
        description="Track GSTR-1 and GSTR-3B and record a separate ARN for each return."
      />

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <Button variant="secondary" size="icon" onClick={() => goMonth(moveMonth(month, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-36 text-center">
          <div className="text-sm font-semibold">{data?.monthLabel || month}</div>
          {data?.quarterLabel && <div className="text-[11px] text-zinc-500">Quarterly filers: {data.quarterLabel}</div>}
        </div>
        <Button variant="secondary" size="icon" onClick={() => goMonth(moveMonth(month, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        {month !== lastMonth() && (
          <Button variant="ghost" size="sm" onClick={() => goMonth(lastMonth())}>
            Last month
          </Button>
        )}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Customers" value={s ? s.total : '—'} icon={Users} tone="blue" sub={s?.noWork ? `${s.noWork} without GST work` : undefined} />
        <StatCard label="GSTR-1 Done" value={s ? `${s.gstr1Filed}/${s.returns}` : '—'} icon={FileCheck2} tone="green" />
        <StatCard label="GSTR-3B Done" value={s ? `${s.gstr3bFiled}/${s.returns}` : '—'} icon={FileCheck2} tone="green" />
        <StatCard label="All Done" value={s ? s.done : '—'} icon={CheckCircle2} tone="green" sub={s && `of ${s.total}`} />
        <StatCard label="Pending" value={s ? s.total - s.done : '—'} icon={FileClock} tone="amber" />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tabs
          value={status}
          onChange={setStatus}
          items={[
            { key: 'all', label: 'All' },
            { key: 'pending', label: 'Pending' },
            { key: 'filed', label: 'Done' },
            ...(showBilling ? [{ key: 'billing', label: 'Needs Billing' }] : []),
          ]}
        />
        <SearchSelect
          options={members.map((m) => ({ value: m._id, label: m.name }))}
          value={member}
          onChange={setMember}
          allLabel="All members"
          placeholder="Search member…"
        />
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, GSTIN, mobile…"
            className="pl-9"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        {!data ? (
          <Spinner />
        ) : data.data.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No customers here"
            message={
              status !== 'all' || member !== 'all' || q
                ? 'Try other filters.'
                : 'Running GST customers show here once their monthly GST work is created (Running GST Filing → Settings).'
            }
            action={
              <Link to="/gst-filing">
                <Button variant="secondary">Running GST Filing</Button>
              </Link>
            }
          />
        ) : (
          <>
            {/* Phones & tablets: cards */}
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
              {data.data.map((r) => (
                <div key={r.filingId} className="rounded-xl border border-zinc-200 p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={r.customer.businessName} />
                    <div className="min-w-0 flex-1">
                      <Link to={`/customers/${r.customer._id}`} className="font-medium hover:underline">
                        {r.customer.businessName}
                      </Link>
                      <div className="text-xs text-zinc-500">
                        {[r.gstNumber, r.firmName, r.customer.phone].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {r.done && <Badge tone="green">Done</Badge>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <Badge>{r.returnType}</Badge>
                    <span className="text-zinc-500">{r.periodLabel}</span>
                    {!r.isRunning && <Badge tone="red">Stopped</Badge>}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <div className="mb-1 text-[11px] font-medium text-zinc-500">GSTR-1</div>
                      <ReturnCell
                        row={r}
                        kind="gstr1"
                        today={today}
                        canManage={canManage}
                        onMarkReturn={handleMarkReturn}
                        onOpenDateModal={setDateModal}
                        isBusy={busyKey === `${r.filingId}:gstr1`}
                      />
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] font-medium text-zinc-500">GSTR-3B</div>
                      <ReturnCell
                        row={r}
                        kind="gstr3b"
                        today={today}
                        canManage={canManage}
                        onMarkReturn={handleMarkReturn}
                        onOpenDateModal={setDateModal}
                        isBusy={busyKey === `${r.filingId}:gstr3b`}
                      />
                    </div>
                  </div>
                  {r.work && (
                    <div className="mt-3">
                      <div className="mb-1 text-[11px] font-medium text-zinc-500">All steps</div>
                      <WorkCell row={r} />
                    </div>
                  )}
                  {showBilling && <div className="mt-3"><BillingCell row={r} onBill={openBilling} /></div>}
                  <div className="mt-3 flex justify-end empty:hidden"><CustomerWhatsApp customer={r.customer} /></div>
                </div>
              ))}
            </div>

            {/* Laptop and up: table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 bg-zinc-50/70 text-left text-xs text-zinc-500">
                    <th className="px-5 py-2.5 font-medium">Customer</th>
                    <th className="px-3 py-2.5 font-medium">Return</th>
                    <th className="px-3 py-2.5 font-medium">GSTR-1</th>
                    <th className="px-3 py-2.5 font-medium">GSTR-3B</th>
                    <th className="px-3 py-2.5 font-medium">All steps</th>
                    <th className="px-5 py-2.5 font-medium">Members</th>
                    {showBilling && <th className="px-3 py-2.5 font-medium">Billing</th>}
                    <th scope="col" className="px-5 py-2.5 text-right font-medium">WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.data.map((r) => (
                    <tr key={r.filingId} className="hover:bg-zinc-50/60">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={r.customer.businessName} />
                          <div>
                            <Link to={`/customers/${r.customer._id}`} className="font-medium hover:underline">
                              {r.customer.businessName}
                            </Link>
                            <div className="font-mono text-xs text-zinc-500">
                              {r.gstNumber || <span className="font-sans text-zinc-400">GSTIN not added</span>}
                            </div>
                            {r.firmName && r.firmName !== r.customer.businessName && (
                              <div className="text-[11px] text-zinc-400">{r.firmName}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <Badge>{r.returnType}</Badge>
                        {!r.isRunning && <Badge tone="red" className="ml-1">Stopped</Badge>}
                        <div className="mt-0.5 text-[11px] text-zinc-400">{r.periodLabel}</div>
                      </td>
                      <td className="px-3 py-3">
                        <ReturnCell
                          row={r}
                          kind="gstr1"
                          today={today}
                          canManage={canManage}
                          onMarkReturn={handleMarkReturn}
                          onOpenDateModal={setDateModal}
                          isBusy={busyKey === `${r.filingId}:gstr1`}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <ReturnCell
                          row={r}
                          kind="gstr3b"
                          today={today}
                          canManage={canManage}
                          onMarkReturn={handleMarkReturn}
                          onOpenDateModal={setDateModal}
                          isBusy={busyKey === `${r.filingId}:gstr3b`}
                        />
                      </td>
                      <td className="px-3 py-3">
                        <WorkCell row={r} />
                      </td>
                      <td className="px-5 py-3 text-xs text-zinc-600">
                        {r.members.length ? r.members.map((m) => m.name).join(', ') : <span className="text-zinc-400">—</span>}
                      </td>
                      {showBilling && <td className="px-3 py-3"><BillingCell row={r} onBill={openBilling} /></td>}
                      <td className="px-5 py-3 text-right"><CustomerWhatsApp customer={r.customer} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {billingRow && <FilingFeeDialog row={billingRow} onClose={() => setBillingRow(null)} onSaved={load} />}
      {dateModal && (
        <Modal
          open={true}
          onClose={() => { if (!busyKey) setDateModal(null); }}
          title={`${RETURN_LABEL[dateModal.kind]} ARN`}
          size="sm"
          footer={
            <>
              <Button variant="secondary" disabled={Boolean(busyKey)} onClick={() => setDateModal(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="gst-return-arn"
                loading={Boolean(busyKey)}
              >
                Save ARN
              </Button>
            </>
          }
        >
          <form id="gst-return-arn" className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            if (busyKey || !dateModal.date) return;
            const saved = await handleMarkReturn(dateModal.filingId, dateModal.period, dateModal.kind, 'filed', dateModal.date, dateModal.arn);
            if (saved) setDateModal(null);
          }}>
            <div>
              <span className="text-xs text-zinc-500">Customer</span>
              <p className="font-semibold text-zinc-900">{dateModal.customerName}</p>
              {dateModal.gstNumber && <p className="text-xs text-zinc-500">{dateModal.gstNumber}</p>}
            </div>
            <div>
              <span className="text-xs text-zinc-500">Period</span>
              <p className="text-sm font-medium text-zinc-700">{dateModal.period}</p>
            </div>
            <Field label="ARN" hint="15 letters and numbers" required>
              <Input required autoFocus pattern="[A-Z0-9]{15}" maxLength={15} value={dateModal.arn} disabled={Boolean(busyKey)}
                onChange={(e) => setDateModal({ ...dateModal, arn: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="Actual Filing Date" required>
              <Input
                type="date"
                value={dateModal.date}
                max={today}
                required
                disabled={Boolean(busyKey)}
                onChange={(e) => setDateModal({ ...dateModal, date: e.target.value })}
              />
            </Field>
          </form>
        </Modal>
      )}
    </div>
  );
}
