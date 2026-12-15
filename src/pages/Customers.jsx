import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Plus, Search, Users } from 'lucide-react';
// import toast from 'react-hot-toast';
import { api, errorMessage } from '../lib/api';
import useQuickAdd from '../lib/useQuickAdd';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../lib/format';
import { gstLabel } from '../lib/gst';
import { clientExcelReport } from '../lib/excelReports';
import PageHeader from '../components/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import Spinner from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import Avatar from '../components/ui/Avatar';
import CustomerFormModal from '../components/CustomerFormModal';
import ExcelReportButton from '../components/ExcelReportButton';
import ImportCustomersModal from '../components/ImportCustomersModal';
// import DeleteCustomersModal from '../components/DeleteCustomersModal';

const NO_FILTERS = {
  service: '',
  gst: '',
  addedBy: '',
  from: '',
  to: '',
};

// "+2" after the main GST number when the customer has more.
function MoreGst({ c }) {
  const more = (c.gsts?.length || 0) - 1;
  return more > 0 ? <span className="ml-1.5 rounded bg-zinc-100 px-1 font-sans text-[10px] font-medium text-zinc-600">+{more} more</span> : null;
}

function ReferredBy({ c }) {
  const p = c.referredByPartner;
  if (p) return <>{p.name}{p.firmName ? ` — ${p.firmName}` : ''} <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600">B2B</span></>;
  return c.referredBy || <span className="text-zinc-400">—</span>;
}

export default function Customers() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canCreate = can('customers', 'create');
//   const canDelete = can('customers', 'delete');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [formOpen, setFormOpen] = useQuickAdd(canCreate);
  const [importOpen, setImportOpen] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [services, setServices] = useState([]);
  const [members, setMembers] = useState([]);
  /* Bulk-delete state
  const [selected, setSelected] = useState(new Set());
  const [selecting, setSelecting] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const [deleteIds, setDeleteIds] = useState(null);
  const [deleting, setDeleting] = useState(false);
  */
  const [refresh, setRefresh] = useState(0);
  const [loadError, setLoadError] = useState('');
  // const filtered = Boolean(q) || Object.values(filters).some(Boolean);
  const resetResults = () => {
    // setSelected(new Set());
    // setSelectionError('');
    setPage(1);
    setData(null);
    setLoadError('');
  };
  const setFilter = (k, v) => { setFilters((f) => ({ ...f, [k]: v })); resetResults(); };
  /*
  const filterToday = () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    setFilters((f) => ({ ...f, from: today, to: today }));
    resetResults();
  };
  */

  useEffect(() => {
    api.get('/services').then((r) => setServices(r.data.services)).catch(() => {});
    api.get('/users').then((r) => setMembers(r.data.users)).catch(() => {});
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.get('/customers', { params: { q, page, limit: 20, ...filters }, signal: controller.signal })
        .then((r) => setData(r.data))
        .catch((err) => { if (!controller.signal.aborted) setLoadError(errorMessage(err)); });
    }, q ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q, page, filters, refresh]);

  /* Bulk-delete actions
  const selectAll = async () => {
    setSelecting(true);
    setSelectionError('');
    try {
      const params = { q, ...filters, limit: 100 };
      const { data: result } = await api.get('/customers', { params: { ...params, page: 1, idsOnly: 'true' } });
      if (Array.isArray(result.ids)) {
        setSelected(new Set(result.ids));
        return;
      }

      // Older servers return a regular page when they receive the IDs-only request.
      if (!Array.isArray(result.customers) || !Number.isInteger(result.total) || !Number.isInteger(result.pages)) {
        throw new Error('The server returned an invalid customer list.');
      }
      const ids = new Set(result.customers.map((customer) => customer._id));
      for (let page = 2; page <= result.pages; page += 1) {
        const { data: next } = await api.get('/customers', { params: { ...params, page } });
        if (next.total !== result.total || next.pages !== result.pages) {
          throw new Error('The matching customer count changed during selection. Try again.');
        }
        if (!Array.isArray(next.customers)) throw new Error('The server returned an invalid customer list.');
        next.customers.forEach((customer) => ids.add(customer._id));
      }
      if (ids.size !== result.total || ids.has(undefined)) {
        throw new Error('The backend returned overlapping customer pages. Deploy the updated backend to select all matching customers.');
      }
      setSelected(ids);
    } catch (err) {
      setSelectionError(errorMessage(err));
    } finally {
      setSelecting(false);
    }
  };

  const deleteCustomers = async (mode) => {
    setDeleting(true);
    try {
      const { data: result } = await api.post('/customers/bulk-delete', { ids: deleteIds, mode });
      toast.success(`${result.deletedCount} customers deleted`);
      setDeleteIds(null);
      resetResults();
      setRefresh((value) => value + 1);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const checkbox = (customer) => (
    <input
      type="checkbox"
      aria-label={`Select ${customer.businessName}`}
      checked={selected.has(customer._id)}
      disabled={selecting}
      onClick={(event) => event.stopPropagation()}
      onChange={(event) => {
        const checked = event.target.checked;
        setSelected((current) => {
          const next = new Set(current);
          if (checked) next.add(customer._id);
          else next.delete(customer._id);
          return next;
        });
      }}
    />
  );
  */

  return (
    <div>
      <PageHeader
        title="Customers"
        description={data ? `${data.total} customer${data.total === 1 ? '' : 's'} in your database` : 'Converted leads and their details'}
        actions={(
          <>
            <ExcelReportButton label="Client Excel Report" filename="client-report.xlsx" load={() => clientExcelReport({ q, ...filters })} />
            {canCreate && <>
              <Button variant="secondary" icon={FileSpreadsheet} onClick={() => setImportOpen(true)}>Import Excel</Button>
              <Button icon={Plus} onClick={() => setFormOpen(true)}>Add customer</Button>
            </>}
          </>
        )}
      />

      <Card>
        <fieldset className="flex flex-wrap items-center gap-2 border-b border-zinc-100 p-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input value={q} onChange={(e) => { setQ(e.target.value); resetResults(); }} placeholder="Search by name, mobile or GST number" className="pl-9" />
          </div>
          {services.length > 0 && (
            <Select value={filters.service} onChange={(e) => setFilter('service', e.target.value)} className="w-auto!">
              <option value="">All services</option>
              {services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </Select>
          )}
          <Select value={filters.gst} onChange={(e) => setFilter('gst', e.target.value)} className="w-auto!">
            <option value="">GST: All</option>
            <option value="running">Running GST filing</option>
            <option value="stopped">GST filing stopped</option>
            <option value="has">Has GST number</option>
            <option value="none">No GST number</option>
            <option value="multiple">More than one GST</option>
          </Select>
          {members.length > 0 && (
            <Select value={filters.addedBy} onChange={(e) => setFilter('addedBy', e.target.value)} className="w-auto!">
              <option value="">Added by: Anyone</option>
              {members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
            </Select>
          )}
          <div className="flex items-center gap-1 text-xs text-zinc-500">
            {/* <span>Added on</span> */}
            <Input type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilter('from', e.target.value)} className="w-auto!" aria-label="Added from" />
            <span>to</span>
            <Input type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilter('to', e.target.value)} className="w-auto!" aria-label="Added to" />
          </div>
          {/*
          <Button variant="secondary" onClick={filterToday}>Today</Button>
          {filtered && (
            <Button variant="secondary" icon={X} onClick={() => { setQ(''); setFilters(NO_FILTERS); resetResults(); }}>Clear</Button>
          )}
          */}
        </fieldset>

        {/*
        {canDelete && (data?.total > 0 || selected.size > 0) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 p-3">
            <Button variant="secondary" loading={selecting} onClick={selectAll}>
              {selecting ? 'Selecting customers…' : `Select all ${data?.total ?? ''} matching customers`}
            </Button>
            {selected.size > 0 && <>
              <span className="text-sm text-zinc-600" aria-live="polite">{selected.size} selected</span>
              <Button variant="ghost" disabled={selecting} onClick={() => setSelected(new Set())}>Clear selection</Button>
              <Button variant="danger" icon={Trash2} disabled={selecting} onClick={() => setDeleteIds([...selected])}>Delete selected</Button>
            </>}
            {selectionError && <p role="alert" className="w-full text-sm text-red-700">{selectionError}</p>}
          </div>
        )}
        */}

        {loadError ? (
          <div role="alert" className="p-4 text-sm text-red-700">{loadError}</div>
        ) : !data ? (
          <Spinner />
        ) : data.customers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={filtered ? 'No matching customers' : 'No customers yet'}
            message={filtered ? 'Try a different search or clear the filters.' : 'When a lead converts, add it here as a customer.'}
            action={!filtered && canCreate && <Button icon={Plus} onClick={() => setFormOpen(true)}>Add customer</Button>}
          />
        ) : (
          <>
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
              {data.customers.map((c) => (
                <div key={c._id} onClick={() => navigate(`/customers/${c._id}`)} className="cursor-pointer rounded-xl border border-zinc-200 p-4 transition-colors hover:bg-zinc-50">
                  <div className="flex items-center gap-3">
                    {/* {canDelete && checkbox(c)} */}
                    <Avatar name={c.businessName} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-zinc-900">{c.businessName}</div>
                      {c.contactPerson && <div className="truncate text-xs text-zinc-500">{c.contactPerson}</div>}
                      {c.ledgerMatches?.map((name) => <div key={name} className="truncate text-xs text-indigo-600">Ledger: {name}</div>)}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-zinc-50 px-3 py-2"><div className="text-[10px] font-semibold uppercase text-zinc-400">Mobile</div><div className="tabular-nums text-zinc-700">{c.phone}</div></div>
                    <div className="rounded-lg bg-zinc-50 px-3 py-2"><div className="text-[10px] font-semibold uppercase text-zinc-400">GST number</div><div className="truncate font-mono text-zinc-700">{c.gstNumber || <span className="font-sans text-zinc-400">—</span>}<MoreGst c={c} /></div></div>
                  </div>
                  {(c.referredByPartner || c.referredBy) && <div className="mt-2 text-xs text-zinc-500">Referred by <ReferredBy c={c} /></div>}
                  <div className="mt-2 flex justify-between text-xs text-zinc-500"><span>by {c.addedBy?.name || '—'}</span><span>{formatDate(c.createdAt)}</span></div>
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-100 text-left text-xs font-medium text-zinc-500">
                    {/* {canDelete && <th scope="col" className="pl-5">Select</th>} */}
                    <th className="px-5 py-2.5 font-medium">Business</th>
                    <th className="px-5 py-2.5 font-medium">Mobile</th>
                    <th className="px-5 py-2.5 font-medium">GST number</th>
                    <th className="px-5 py-2.5 font-medium">Referred by</th>
                    <th className="px-5 py-2.5 font-medium">Added by</th>
                    <th className="px-5 py-2.5 font-medium">Added on</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data.customers.map((c) => (
                    <tr key={c._id} onClick={() => navigate(`/customers/${c._id}`)} className="cursor-pointer transition-colors hover:bg-zinc-50">
                      {/* {canDelete && <td className="pl-5">{checkbox(c)}</td>} */}
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={c.businessName} />
                          <div className="min-w-0">
                            <div className="truncate font-medium text-zinc-900">{c.businessName}</div>
                            {c.contactPerson && <div className="truncate text-xs text-zinc-500">{c.contactPerson}</div>}
                            {c.ledgerMatches?.map((name) => <div key={name} className="truncate text-xs text-indigo-600">Ledger: {name}</div>)}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3 tabular-nums text-zinc-700">{c.phone}</td>
                      <td className="px-5 py-3 font-mono text-xs text-zinc-700" title={(c.gsts || []).map(gstLabel).join('\n')}>{c.gstNumber || <span className="font-sans text-zinc-400">—</span>}<MoreGst c={c} /></td>
                      <td className="px-5 py-3 text-zinc-700"><ReferredBy c={c} /></td>
                      <td className="px-5 py-3 text-zinc-700">{c.addedBy?.name || '—'}</td>
                      <td className="px-5 py-3 text-zinc-500">{formatDate(c.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.pages > 1 && (
              <div className="flex items-center justify-between border-t border-zinc-100 px-5 py-3 text-xs text-zinc-500">
                <span>Page {data.page} of {data.pages}</span>
                <div className="flex gap-1">
                  <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                  <Button variant="secondary" size="icon" disabled={page >= data.pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      <ImportCustomersModal open={importOpen} onClose={() => setImportOpen(false)} onImported={() => { resetResults(); setRefresh((value) => value + 1); }} />
      {/* {deleteIds && <DeleteCustomersModal count={deleteIds.length} onClose={() => setDeleteIds(null)} onConfirm={deleteCustomers} loading={deleting} />} */}
      <CustomerFormModal open={formOpen} onClose={() => setFormOpen(false)} onSaved={(c) => navigate(`/customers/${c._id}`)} />
    </div>
  );
}
