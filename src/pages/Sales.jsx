import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Download, FileSpreadsheet, FileText, IndianRupee, Landmark, Plus, Receipt, Search, TrendingUp, Wallet } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import useQuickAdd from '../lib/useQuickAdd';
import { useAuth } from '../context/AuthContext';
import { formatMoney, localToday, shortDay } from '../lib/format';
import { SALE_STATUS_TONE } from '../lib/sales';
import PageHeader from '../components/PageHeader';
import ExcelReportButton from '../components/ExcelReportButton';
import { salesExcelReport } from '../lib/excelReports';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Tabs from '../components/ui/Tabs';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import { Input, Select } from '../components/ui/Field';
import SaleDialog from '../components/sales/SaleDialog';
import SaleDetail from '../components/sales/SaleDetail';
import CollectDialog from '../components/sales/CollectDialog';
import RecordPaymentModal from '../components/sales/RecordPaymentModal';
import ReceivePaymentDialog from '../components/sales/ReceivePaymentDialog';
import ImportCollectionModal from '../components/sales/ImportCollectionModal';
import { downloadCsv } from '../lib/sheet';

function Stat({ label, value, icon: Icon, tone, sub }) {
  const tones = { zinc: 'bg-zinc-100 text-zinc-700', green: 'bg-emerald-50 text-emerald-600', blue: 'bg-blue-50 text-blue-600', amber: 'bg-amber-50 text-amber-600', rose: 'bg-rose-50 text-rose-600', violet: 'bg-violet-50 text-violet-600' };
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between"><span className="text-xs font-medium text-zinc-500">{label}</span><span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tones[tone]}`}><Icon className="h-3.5 w-3.5" /></span></div>
      <div className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 truncate text-xs text-zinc-500">{sub}</div>}
    </Card>
  );
}

function SalesTab({ month, date, refreshKey, onOpen, onCollect, canCollect, onPaymentSaved, gstSales = false }) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [allPending, setAllPending] = useState(true);
  const [service, setService] = useState('');
  const [services, setServices] = useState([]);
  const [partner, setPartner] = useState('');
  const [partners, setPartners] = useState([]);
  const [selected, setSelected] = useState([]);
  const [receiving, setReceiving] = useState(false);
  const { can } = useAuth();
  const effectiveMonth = !date && status === 'open' && allPending ? 'all' : month;

  const saleFilters = (text) => ({
    ...(gstSales && { gstSales: 'true' }),
    ...(date ? { from: date, to: date } : { month: effectiveMonth }),
    search: text || undefined,
    status: status || undefined,
    b2bPartner: partner || undefined,
    service: service || undefined,
  });

  useEffect(() => { setSelected([]); }, [refreshKey]);
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => {
    if (can('b2b', 'view')) api.get('/b2b').then((r) => setPartners(r.data.data)).catch(() => setPartners([]));
    else setPartners([]);
  }, [can]);
  useEffect(() => { api.get('/services/sale-options').then((r) => setServices(r.data.services || [])).catch(() => setServices([])); }, []);
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    api.get('/sales', {
      signal: controller.signal,
      params: saleFilters(q),
    }).then((r) => { if (!controller.signal.aborted) setData(r.data); })
      .catch((error) => {
        if (!controller.signal.aborted) setData({ error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [month, date, q, status, partner, service, allPending, refreshKey, gstSales]);

  const s = data?.stats;
  const selectedTotal = selected.reduce((total, sale) => total + sale.balance, 0);
  const isSelected = (sale) => selected.some((item) => item._id === sale._id);
  const saleCheckbox = (sale) => (
    <input
      type="checkbox"
      aria-label={`Select sale ${sale.saleNo} for payment`}
      checked={isSelected(sale)}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => {
        const checked = event.target.checked;
        setSelected((items) => checked ? [...items, sale] : items.filter((item) => item._id !== sale._id));
      }}
      className="h-4 w-4 shrink-0 cursor-pointer accent-zinc-900"
    />
  );
  return (
    <>
      {s && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Stat label="Total sales" value={formatMoney(s.total)} icon={TrendingUp} tone="zinc" sub={`${s.count} sale${s.count === 1 ? '' : 's'}`} />
          <Stat label="Professional fee" value={formatMoney(s.professional)} icon={IndianRupee} tone="blue" sub="Your income" />
          <Stat label="Government fee" value={formatMoney(s.govt)} icon={Landmark} tone="violet" sub="Paid to govt" />
          <Stat label="Received" value={formatMoney(s.received)} icon={Banknote} tone="green" sub={s.discount ? `${formatMoney(s.discount)} discount` : 'Against these sales'} />
          <Stat label="Pending" value={formatMoney(s.balance)} icon={Wallet} tone="rose" sub="On these sales" />
          <Stat label="B2B commission" value={formatMoney(s.commission)} icon={Receipt} tone="amber" sub="Partners' share" />
        </div>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer, work, sale no…" className="pl-9" />
        </div>
        <div className="w-40">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All status</option>
            <option value="open">Payment pending</option>
            {['Pending', 'Partial', 'Cleared', 'Written Off'].map((x) => <option key={x}>{x}</option>)}
          </Select>
        </div>
        {status === 'open' && !date && (
          <label className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={allPending}
              onChange={(e) => setAllPending(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-300 accent-zinc-900"
            />
            <span>All months ({data?.stats?.count || 0} pending)</span>
          </label>
        )}
        {services.length > 0 && (
          <div className="w-48">
            <Select value={service} onChange={(e) => setService(e.target.value)}>
              <option value="">All services</option>
              {services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </Select>
          </div>
        )}
        {partners.length > 0 && (
          <div className="w-48">
            <Select value={partner} onChange={(e) => setPartner(e.target.value)}>
              <option value="">All partners</option>
              {partners.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </Select>
          </div>
        )}
        <ExcelReportButton label="Sales Excel Report" filename={`${gstSales ? 'gst-sales' : 'sales'}-${date || effectiveMonth}.xlsx`} load={() => salesExcelReport(saleFilters(q))} />
      </div>
      {canCollect && selected.length > 0 && (
        <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 shadow-sm">
          <span className="text-sm font-medium text-zinc-800" role="status">
            {selected.length} selected · {formatMoney(selectedTotal)} pending
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear selection</Button>
            <Button size="sm" icon={IndianRupee} onClick={() => setReceiving(true)}>Collect selected</Button>
          </div>
        </div>
      )}
      {s && s.count > data.data.length && (
        <p className="mb-3 text-sm text-zinc-600">Showing the latest {data.data.length.toLocaleString('en-IN')} of {s.count.toLocaleString('en-IN')} matching sales. Use the Excel report for the full list.</p>
      )}
      <Card className="overflow-hidden">
        {!data ? <Spinner /> : data.error ? (
          <p role="alert" className="p-5 text-sm text-rose-700">{data.error}</p>
        ) : data.data.length === 0 ? (
          <EmptyState icon={FileText} title={date ? 'No sales on this date' : 'No sales in this period'} message="Create a sale for a customer — or from a customer's page next to an assigned service." />
        ) : (
          <>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
            {data.data.map((s) => (
              <div key={s._id} onClick={() => onOpen(s._id)} className="cursor-pointer rounded-xl border border-zinc-200 p-4 hover:bg-zinc-50">
                <div className="flex items-start justify-between gap-2">
                  {canCollect && s.balance > 0 && saleCheckbox(s)}
                  <div className="min-w-0">
                    <div className="truncate font-medium">{s.customer?.businessName}</div>
                    {s.firmName && <div className="truncate text-xs text-blue-700">{s.firmName}{s.ownerName ? ` (${s.ownerName})` : ''}</div>}
                    <div className="text-xs text-zinc-500"><span className="font-mono font-semibold">{s.saleNo}</span> · {shortDay(s.saleDate)}</div>
                  </div>
                  <Badge tone={SALE_STATUS_TONE[s.status]}>{s.status}</Badge>
                </div>
                <div className="mt-1 text-xs text-zinc-500">{s.title}{s.b2bPartner && <span className="text-amber-700"> · via {s.b2bPartner.name} ({s.b2bPercent}%)</span>}{s.soldBy && <span> · {s.soldBy.name}</span>}</div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-zinc-50 py-2"><dt className="text-[10px] font-semibold uppercase text-zinc-400">Total</dt><dd className="text-sm font-semibold tabular-nums">{formatMoney(s.totalAmount)}</dd></div>
                  <div className="rounded-lg bg-zinc-50 py-2"><dt className="text-[10px] font-semibold uppercase text-zinc-400">Received</dt><dd className="text-sm tabular-nums text-emerald-700">{formatMoney(s.receivedAmount)}</dd></div>
                  <div className="rounded-lg bg-zinc-50 py-2"><dt className="text-[10px] font-semibold uppercase text-zinc-400">Pending</dt><dd className={`text-sm font-semibold tabular-nums ${s.balance > 0 ? 'text-rose-600' : 'text-zinc-400'}`}>{formatMoney(s.balance)}</dd></div>
                </dl>
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-zinc-500">
                  <span>Prof. {formatMoney(s.professionalFee)} · Govt {formatMoney(s.govtFee)}</span>
                  {canCollect && s.balance > 0 && <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onCollect(s); }}>Collect</Button>}
                </div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-100 bg-zinc-50/70 text-left text-xs text-zinc-500">
                  {canCollect && <th scope="col" className="w-10 pl-4"><span className="sr-only">Select for payment</span></th>}
                  <th className="px-4 py-2.5 font-medium">Sale</th>
                  <th className="px-4 py-2.5 font-medium">Customer / Work</th>
                  <th className="px-3 py-2.5 text-right font-medium">Prof. fee</th>
                  <th className="px-3 py-2.5 text-right font-medium">Govt fee</th>
                  <th className="px-3 py-2.5 text-right font-medium">Total</th>
                  <th className="px-3 py-2.5 text-right font-medium">Received</th>
                  <th className="px-3 py-2.5 text-right font-medium">Pending</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {data.data.map((s) => (
                  <tr key={s._id} onClick={() => onOpen(s._id)} className="cursor-pointer hover:bg-zinc-50">
                    {canCollect && <td className="pl-4">{s.balance > 0 && saleCheckbox(s)}</td>}
                    <td className="whitespace-nowrap px-4 py-3"><div className="font-mono text-xs font-semibold">{s.saleNo}</div><div className="text-xs text-zinc-500">{shortDay(s.saleDate)}</div></td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{s.customer?.businessName}</div>
                      {s.firmName && <div className="truncate text-xs text-blue-700">{s.firmName}{s.ownerName ? ` (${s.ownerName})` : ''}</div>}
                      <div className="text-xs text-zinc-500">{s.title}{s.b2bPartner && <span className="text-amber-700"> · via {s.b2bPartner.name} ({s.b2bPercent}%)</span>}{s.soldBy && <span> · {s.soldBy.name}</span>}</div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatMoney(s.professionalFee)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-zinc-500">{formatMoney(s.govtFee)}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatMoney(s.totalAmount)}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-emerald-700">{formatMoney(s.receivedAmount)}</td>
                    <td className={`px-3 py-3 text-right font-semibold tabular-nums ${s.balance > 0 ? 'text-rose-600' : 'text-zinc-400'}`}>{formatMoney(s.balance)}</td>
                    <td className="px-3 py-3"><Badge tone={SALE_STATUS_TONE[s.status]}>{s.status}</Badge></td>
                    <td className="px-4 py-3 text-right">
                      {canCollect && s.balance > 0 && <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onCollect(s); }}>Collect</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
      {canCollect && receiving && (
        <ReceivePaymentDialog open acrossCustomers sales={selected}
          onClose={() => setReceiving(false)}
          onDone={() => {
            setReceiving(false);
            onPaymentSaved();
          }} />
      )}
    </>
  );
}

// Collection entries laid out like the office Excel sheet: DATE | AMOUNT | MODE | SR NO | NAME | SERVICE | PARTNER NAME.
const payRow = (p) => ({
  date: p.date,
  amount: p.amount,
  mode: p.mode === 'Bank' && p.bank?.name ? p.bank.name : p.mode, // TGPAY etc. = the bank account
  srNo: p.reference || '',
  name: p.customer?.businessName || '',
  service: p.sale?.service?.name || p.sale?.title || '',
  partner: p.sale?.b2bPartner?.name || p.sale?.referredBy || 'Self',
});
const ddmmyyyy = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

function PaymentsTab({ month, date, refreshKey, onOpen }) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('');
  const [partner, setPartner] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    api.get('/sales/payments', {
      params: date ? { from: date, to: date } : { month },
      signal: controller.signal,
    }).then((r) => { if (!controller.signal.aborted) setData(r.data); })
      .catch((error) => {
        if (!controller.signal.aborted) setData({ error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [month, date, refreshKey]);
  const s = data?.stats;

  const all = (data?.data || []).map((p) => ({ p, r: payRow(p) }));
  const modes = [...new Set(all.map((x) => x.r.mode))].sort();
  const partners = [...new Set(all.map((x) => x.r.partner))].sort((a, b) => a.localeCompare(b));
  const q = search.trim().toLowerCase();
  const rows = all.filter(({ r }) => (!mode || r.mode === mode) && (!partner || r.partner === partner)
    && (!q || [r.name, r.service, r.srNo, r.partner, String(r.amount)].some((v) => v.toLowerCase().includes(q))));
  const shown = rows.reduce((a, x) => a + x.p.amount, 0);
  const filtered = rows.length !== all.length;

  const download = () => downloadCsv(
    [['DATE', 'AMOUNT', 'MODE', 'SR NO', 'NAME', 'SERVICE', 'PARTNER NAME'], ...rows.map(({ r }) => [ddmmyyyy(r.date), String(r.amount), r.mode.toUpperCase(), r.srNo, r.name.toUpperCase(), r.service.toUpperCase(), r.partner.toUpperCase()])],
    `collection-${date || month}.csv`
  );

  return (
    <>
      {s && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Collection" value={formatMoney(s.amount)} icon={Banknote} tone="green" sub={`${s.count} payment${s.count === 1 ? '' : 's'}`} />
          <Stat label="Of which govt fee" value={formatMoney(s.govt)} icon={Landmark} tone="violet" />
          <Stat label="Net business" value={formatMoney(s.professional)} icon={TrendingUp} tone="blue" sub="Collection − govt fee" />
          <Stat label="By mode" value={Object.keys(s.byMode).length ? '' : '—'} icon={Wallet} tone="zinc" sub={Object.entries(s.byMode).map(([m, v]) => `${m} ${formatMoney(v)}`).join(' · ')} />
        </div>
      )}
      {data && all.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, service, sr no…" className="pl-9" />
          </div>
          <Select value={mode} onChange={(e) => setMode(e.target.value)} className="w-auto!"><option value="">All modes</option>{modes.map((m) => <option key={m}>{m}</option>)}</Select>
          <Select value={partner} onChange={(e) => setPartner(e.target.value)} className="w-auto! max-w-52"><option value="">All partners</option>{partners.map((m) => <option key={m}>{m}</option>)}</Select>
          {filtered && <span className="text-sm text-zinc-500">{rows.length} entries · <b className="text-zinc-800">{formatMoney(shown)}</b></span>}
          <Button variant="secondary" size="sm" icon={Download} onClick={download} disabled={!rows.length} className="ml-auto">Download Excel</Button>
        </div>
      )}
      <Card className="overflow-hidden">
        {!data ? <Spinner /> : data.error ? (
          <p role="alert" className="p-5 text-sm text-rose-700">{data.error}</p>
        ) : all.length === 0 ? (
          <EmptyState icon={Banknote} title="No payments in this period" />
        ) : rows.length === 0 ? (
          <EmptyState icon={Search} title="No entries match" message="Try another search or filter." />
        ) : (
          <>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
            {rows.map(({ p, r }) => (
              <div key={p._id} onClick={() => p.sale && onOpen(p.sale._id)} className="cursor-pointer rounded-xl border border-zinc-200 p-4 hover:bg-zinc-50">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{r.name}</div>
                    <div className="text-xs text-zinc-500">{ddmmyyyy(r.date)}{r.srNo && <> · Sr {r.srNo}</>}</div>
                  </div>
                  <div className="text-right font-semibold tabular-nums">{formatMoney(r.amount)}</div>
                </div>
                <div className="mt-1 truncate text-xs text-zinc-600">{r.service}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500"><Badge>{r.mode}</Badge><span>Partner: {r.partner}</span></div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto lg:block"><table className="w-full min-w-[760px] text-sm">
            <thead><tr className="bg-emerald-800 text-left text-xs font-semibold uppercase tracking-wide text-white">
              <th className="px-4 py-2.5">Date</th><th className="px-3 py-2.5 text-right">Amount</th><th className="px-3 py-2.5">Mode</th><th className="px-3 py-2.5 text-right">Sr No</th>
              <th className="px-4 py-2.5">Name</th><th className="px-4 py-2.5">Service</th><th className="px-4 py-2.5">Partner Name</th>
            </tr></thead>
            <tbody>
              {rows.map(({ p, r }, i) => (
                <tr key={p._id} onClick={() => p.sale && onOpen(p.sale._id)} title={p.sale ? `${p.sale.saleNo} · govt ${formatMoney(p.govtPart)} · professional ${formatMoney(p.professionalPart)}` : undefined}
                  className={`cursor-pointer border-b border-zinc-100 uppercase hover:bg-emerald-50/60 ${i % 2 ? 'bg-zinc-50/70' : 'bg-white'}`}>
                  <td className="whitespace-nowrap px-4 py-2 tabular-nums">{ddmmyyyy(r.date)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.amount.toLocaleString('en-IN')}{p.discount > 0 && <div className="text-[10px] normal-case text-zinc-400">+{formatMoney(p.discount)} disc.</div>}</td>
                  <td className="px-3 py-2">{r.mode}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.srNo}</td>
                  <td className="px-4 py-2">{r.name}</td>
                  <td className="px-4 py-2">{r.service}</td>
                  <td className="px-4 py-2">{r.partner}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t-2 border-zinc-200 bg-zinc-50 font-semibold">
              <td className="px-4 py-2.5 text-xs uppercase text-zinc-500">Total</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{shown.toLocaleString('en-IN')}</td>
              <td colSpan={5} className="px-3 py-2.5 text-xs font-normal text-zinc-500">{rows.length} entries</td>
            </tr></tfoot>
          </table></div>
          </>
        )}
      </Card>
    </>
  );
}

const OUTSTANDING_CHANNELS = [
  { key: 'b2b', label: 'B2B Pending' },
  { key: 'b2c', label: 'B2C Pending' },
];

function OutstandingName({ row, byPartner }) {
  const details = byPartner
    ? [row.partner?.firmName, row.partner?.phone]
    : [row.customer.contactPerson, row.customer.phone];
  return (
    <>
      {byPartner ? (
        <div className="truncate font-medium">{row.partner?.name || 'Unknown partner'}</div>
      ) : (
        <Link to={`/customers/${row.customer._id}`} className="block truncate font-medium hover:underline">{row.customer.businessName}</Link>
      )}
      <div className="text-xs text-zinc-500">{details.filter(Boolean).join(' · ')}</div>
    </>
  );
}

function OutstandingTab({ refreshKey, onCollect }) {
  const [channel, setChannel] = useState(OUTSTANDING_CHANNELS[0].key);
  return (
    <>
      <Tabs className="mb-4" items={OUTSTANDING_CHANNELS} value={channel} onChange={setChannel} />
      <OutstandingList key={`${channel}-${refreshKey}`} channel={channel} onCollect={channel === 'b2c' ? onCollect : undefined} />
    </>
  );
}

function OutstandingList({ channel, onCollect }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get('/sales/outstanding', { params: { channel }, signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (data.channel === channel) setData(data);
        else setFailed('Restart the Sales API to load separate B2B and B2C pending collections.');
      })
      .catch(() => { if (!controller.signal.aborted) setFailed('Could not load pending collections.'); });
    return () => controller.abort();
  }, [channel]);
  const byPartner = channel === 'b2b';
  const today = localToday();
  const age = (d) => Math.round((new Date(today) - new Date(d)) / 86400000);
  return (
    <>
      {data && <div className="mb-4 text-sm text-zinc-600">Total {channel.toUpperCase()} pending <b className="text-rose-600">{formatMoney(data.total)}</b></div>}
      <Card className="overflow-hidden">
        {failed ? <p role="alert" className="p-4 text-sm text-rose-600">{failed}</p> : !data ? <Spinner /> : data.data.length === 0 ? (
          <EmptyState icon={Wallet} title="Nothing outstanding" message={`There are no pending ${channel.toUpperCase()} collections.`} />
        ) : (
          <>
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
            {data.data.map((r) => (
              <div key={r._id} className="rounded-xl border border-zinc-200 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <OutstandingName row={r} byPartner={byPartner} />
                  </div>
                  <div className="text-right font-semibold tabular-nums text-rose-600">{formatMoney(r.balance)}</div>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-zinc-50 py-2"><dt className="text-[10px] font-semibold uppercase text-zinc-400">Open sales</dt><dd className="text-sm font-semibold tabular-nums">{r.sales}</dd></div>
                  <div className="rounded-lg bg-zinc-50 py-2"><dt className="text-[10px] font-semibold uppercase text-zinc-400">Billed</dt><dd className="text-sm tabular-nums">{formatMoney(r.total)}</dd></div>
                  <div className="rounded-lg bg-zinc-50 py-2"><dt className="text-[10px] font-semibold uppercase text-zinc-400">Received</dt><dd className="text-sm tabular-nums text-emerald-700">{formatMoney(r.received)}</dd></div>
                </dl>
                {onCollect && <Button className="mt-3 w-full" size="sm" icon={IndianRupee} onClick={() => onCollect(r.customer)}>Collect</Button>}
                <div className="mt-2 text-xs text-zinc-500">Oldest {shortDay(r.oldest)} · <span className={age(r.oldest) > 30 ? 'font-semibold text-rose-600' : ''}>{age(r.oldest)} days</span></div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto lg:block"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b border-zinc-100 bg-zinc-50/70 text-left text-xs text-zinc-500">
              <th className="px-4 py-2.5 font-medium">{byPartner ? 'Partner' : 'Customer'}</th><th className="px-3 py-2.5 text-center font-medium">Open sales</th><th className="px-3 py-2.5 text-right font-medium">Billed</th>
              <th className="px-3 py-2.5 text-right font-medium">Received</th><th className="px-3 py-2.5 text-right font-medium">Outstanding</th><th className="px-4 py-2.5 font-medium">Oldest</th>
              {onCollect && <th scope="col" className="px-4 py-2.5 text-right font-medium">Action</th>}
            </tr></thead>
            <tbody className="divide-y divide-zinc-100">
              {data.data.map((r) => (
                <tr key={r._id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3"><OutstandingName row={r} byPartner={byPartner} /></td>
                  <td className="px-3 py-3 text-center tabular-nums">{r.sales}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatMoney(r.total)}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-emerald-700">{formatMoney(r.received)}</td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums text-rose-600">{formatMoney(r.balance)}</td>
                  <td className="px-4 py-3 text-xs text-zinc-500">{shortDay(r.oldest)} · <span className={age(r.oldest) > 30 ? 'font-semibold text-rose-600' : ''}>{age(r.oldest)} days</span></td>
                  {onCollect && <td className="px-4 py-3 text-right"><Button size="sm" icon={IndianRupee} onClick={() => onCollect(r.customer)}>Collect</Button></td>}
                </tr>
              ))}
            </tbody>
          </table></div>
          </>
        )}
      </Card>
    </>
  );
}

export default function Sales() {
  const { can, isSuperAdmin } = useAuth();
  const [tab, setTab] = useState('sales');
  const [month, setMonth] = useState(localToday().slice(0, 7));
  const [date, setDate] = useState('');
  const [newOpen, setNewOpen] = useQuickAdd(can('sales', 'create'));
  const [openId, setOpenId] = useState(null);
  const [collecting, setCollecting] = useState(null);
  const [recordOpen, setRecordOpen] = useState(false);
  const [outstandingCustomer, setOutstandingCustomer] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);
  const canCollect = can('sales', 'collect') || can('sales', 'edit');
  const today = localToday();
  const selectDate = (value) => {
    setDate(value);
    if (value) setMonth(value.slice(0, 7));
  };

  return (
    <div>
      <PageHeader
        title="Sales"
        description="Sales with professional & government fee, payments received and who still owes."
        actions={
          <>
            {tab !== 'outstanding' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button type="button" variant={date === today ? 'primary' : 'secondary'} onClick={() => selectDate(today)}>Today</Button>
                <div className="w-36">
                  <Input type="date" title="Filter by date" placeholder="Select date" value={date} onChange={(e) => selectDate(e.target.value)} />
                </div>
                <div className="w-40">
                  <Input
                    type="month"
                    value={date || month === 'all' ? '' : month}
                    title="Filter by month"
                    onChange={(e) => {
                      if (!e.target.value) return;
                      setDate('');
                      setMonth(e.target.value);
                    }}
                  />
                </div>
                <Button
                  size="sm"
                  variant={month === 'all' ? 'primary' : 'secondary'}
                  onClick={() => { setDate(''); setMonth(month === 'all' ? today.slice(0, 7) : 'all'); }}
                  title={month === 'all' ? 'Filter by month' : 'Show all months across all time'}
                >
                  {month === 'all' ? 'All Time' : 'All'}
                </Button>
              </div>
            )}
            {can('sales', 'create') && canCollect && <Button variant="secondary" icon={FileSpreadsheet} onClick={() => setImportOpen(true)}>Import Excel</Button>}
            {canCollect && <Button variant="secondary" icon={IndianRupee} onClick={() => setRecordOpen(true)}>Record Payment</Button>}
            {can('sales', 'create') && <Button icon={Plus} onClick={() => setNewOpen(true)}>New Sale</Button>}
          </>
        }
      />
      <Tabs className="mb-5" value={tab} onChange={setTab} items={[{ key: 'sales', label: 'Sales' }, ...(isSuperAdmin ? [{ key: 'gst-sales', label: 'GST Sales' }] : []), { key: 'payments', label: 'Payments Received' }, { key: 'outstanding', label: 'Outstanding' }]} />
      {tab === 'sales' && <SalesTab month={month} date={date} refreshKey={refreshKey} onOpen={setOpenId} onCollect={setCollecting} canCollect={canCollect} onPaymentSaved={refresh} />}
      {tab === 'gst-sales' && isSuperAdmin && <SalesTab month={month} date={date} refreshKey={refreshKey} onOpen={setOpenId} onCollect={setCollecting} canCollect={canCollect} onPaymentSaved={refresh} gstSales />}
      {tab === 'payments' && <PaymentsTab month={month} date={date} refreshKey={refreshKey} onOpen={setOpenId} />}
      {tab === 'outstanding' && <OutstandingTab refreshKey={refreshKey} onCollect={canCollect ? setOutstandingCustomer : undefined} />}

      <SaleDialog open={newOpen} onClose={() => setNewOpen(false)} onSaved={refresh} />
      <SaleDetail saleId={openId} onClose={() => setOpenId(null)} onChanged={refresh} />
      <CollectDialog sale={collecting} onClose={() => setCollecting(null)} onDone={refresh} />
      <RecordPaymentModal
        open={recordOpen || Boolean(outstandingCustomer)}
        onClose={() => { setRecordOpen(false); setOutstandingCustomer(null); }}
        onDone={refresh}
        outstandingCustomer={outstandingCustomer}
      />
      <ImportCollectionModal open={importOpen} onClose={() => setImportOpen(false)} onImported={refresh} />
    </div>
  );
}
