import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { formatDate, formatMoney, localToday } from '../../lib/format';
import { PAY_MODES } from '../../lib/sales';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Field';
import SearchSelect from '../tasks/SearchSelect';
import TaskDialog from '../tasks/TaskDialog';
import BankSelect from '../BankSelect';
import FirmSelect from '../FirmSelect';

/**
 * Create / edit a sale. `preset` can fix the customer and pre-pick an assigned
 * service (e.g. "Create sale" from the customer page).
 */
export default function SaleDialog({ open, onClose, onSaved, sale, preset, invoiceMode = false, onCreate, embedded = false, formId = 'sale-form', onSchedule }) {
  const { user, can } = useAuth();
  const editing = Boolean(sale?._id);
  const assigning = Boolean(onCreate);
  const canIncentive = assigning && can('incentives', 'manage');
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]); // customer's assigned services
  const [allServices, setAllServices] = useState([]); // company master services
  const [serviceHint, setServiceHint] = useState('');
  const [gsts, setGsts] = useState([]); // customer's firms
  const [members, setMembers] = useState([]);
  const [partners, setPartners] = useState([]);
  const [f, setF] = useState({});
  const [additionalItems, setAdditionalItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [incentiveEdited, setIncentiveEdited] = useState(false);
  const [customerFormOpen, setCustomerFormOpen] = useState(false);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduledTasks, setScheduledTasks] = useState([]);

  useEffect(() => {
    if (!open) return;
    setCustomerFormOpen(false);
    setScheduleOpen(false);
    setScheduledTasks([]);
    setAdditionalItems([]);
    setIncentiveEdited(false);
    const controller = new AbortController();
    setCustomers([]);
    api.get('/customers/options', { signal: controller.signal })
      .then(({ data }) => {
        const ids = new Set(data.data.map((customer) => customer._id));
        setCustomers((list) => [...data.data, ...list.filter((customer) => !ids.has(customer._id))]);
      })
      .catch((err) => {
        if (!controller.signal.aborted) toast.error(errorMessage(err));
      });
    setAllServices([]);
    setServiceHint('Loading company services…');
    api.get('/services/sale-options', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setAllServices(data.services || []);
        setServiceHint(data.services?.length ? '' : 'No active company services found.');
      })
      .catch((error) => {
        if (!controller.signal.aborted) setServiceHint(`Could not load company services. ${errorMessage(error)}`);
      });
    api.get('/users', { params: { active: true } }).then((r) => setMembers(r.data.users));
    api.get(assigning ? '/b2b/options' : '/b2b', { signal: controller.signal }).then((r) => {
      if (controller.signal.aborted) return;
      const options = assigning ? r.data.data : r.data.data.filter((p) => p.isActive || p._id === (sale?.b2bPartner?._id || sale?.b2bPartner));
      setPartners(options);
      if (assigning && preset?.b2bPartner) setF((current) => current.b2bPartner === preset.b2bPartner && current.b2bPercent === ''
        ? { ...current, b2bPercent: options.find((partner) => partner._id === preset.b2bPartner)?.percentage ?? '' } : current);
    }).catch(() => { if (!controller.signal.aborted) setPartners([]); });
    setF(
      editing
        ? {
            customer: sale.customer?._id || sale.customer, customerService: sale.customerService || '', service: sale.service?._id || sale.service || '', gstNumber: sale.gstNumber || '', title: sale.title,
            professionalFee: sale.professionalFee, govtFee: sale.govtFee, saleDate: sale.saleDate,
            soldBy: sale.soldBy?._id || sale.soldBy || '', b2bPartner: sale.b2bPartner?._id || sale.b2bPartner || '', b2bPercent: sale.b2bPercent ?? '', referredBy: sale.referredBy || '', referralAmount: sale.referralAmount || '', notes: sale.notes || '',
          }
        : {
            customer: preset?.customer || '', customerService: preset?.customerService || '', service: preset?.service || '', gstNumber: preset?.gstNumber || '', title: preset?.title || '',
            professionalFee: preset?.professionalFee ?? '', govtFee: '', saleDate: preset?.saleDate || localToday(), soldBy: user._id,
            b2bPartner: preset?.b2bPartner || '', b2bPercent: preset?.b2bPercent ?? '', referredBy: preset?.referredBy || '', referralAmount: '',
            notes: '', receivedNow: '', receivedMode: 'Cash', receivedBank: '', ...(assigning && { incentiveMember: '', incentive: '' }),
          }
    );
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Load the chosen customer's assigned services.
  useEffect(() => {
    if (!open || !f.customer) { setGsts([]); return setServices([]); }
    const controller = new AbortController();
    setServices([]);
    setGsts([]);
    api.get(`/customers/${f.customer}`, { signal: controller.signal }).then((r) => {
      if (controller.signal.aborted) return;
      setServices(r.data.services || []);
      const list = r.data.customer.gsts || [];
      setGsts(list);
      // A customer with a single firm bills to it by default.
      if (!assigning && !editing && list.length === 1) setF((x) => (x.customerService || x.gstNumber ? x : { ...x, gstNumber: list[0].gstNumber }));
    }).catch(() => {});
    return () => controller.abort();
  }, [open, f.customer, editing, assigning]);

  useEffect(() => {
    if (!open || !canIncentive || !f.service || !f.incentiveMember || incentiveEdited) return;
    const controller = new AbortController();
    api.get('/referrals/suggest-incentive', { params: { service: f.service, fee: Number(f.professionalFee) || 0 }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setF((current) => ({ ...current, incentive: data.incentive })); })
      .catch(() => {});
    return () => controller.abort();
  }, [open, canIncentive, f.service, f.incentiveMember, f.professionalFee, incentiveEdited]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const pickCustomer = (id) => {
    setF((x) => ({ ...x, customer: id === 'all' ? '' : id, customerService: '', gstNumber: '' }));
    setAdditionalItems((items) => items.map((item) => ({ ...item, customerService: '' })));
  };
  const addCustomer = async (e) => {
    e.preventDefault();
    if (addingCustomer) return;
    const fields = new FormData(e.currentTarget);
    const businessName = fields.get('businessName').trim();
    if (!businessName) return toast.error('Enter the customer or business name');

    setAddingCustomer(true);
    try {
      const phone = fields.get('phone');
      const { data: { customer } } = await api.post('/customers', { businessName, quickAdd: true, phone });
      setCustomers((list) => list.some((c) => c._id === customer._id) ? list : [...list, customer]);
      pickCustomer(customer._id);
      setCustomerFormOpen(false);
      toast.success('Customer added');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAddingCustomer(false);
    }
  };
  const pickAssignedService = (id) => {
    const s = services.find((x) => x._id === id);
    setF((x) => ({
      ...x,
      customerService: id,
      service: s?.service?._id || '',
      ...(s?.gstNumber && { gstNumber: s.gstNumber }),
      ...(s && !editing && {
        title: [s.service?.name, s.periodLabel].filter(Boolean).join(' · '),
        professionalFee: s.service?.price || x.professionalFee || '',
      }),
    }));
  };
  const pickMasterService = (id) => {
    const s = allServices.find((x) => x._id === id);
    setF((x) => ({
      ...x,
      customerService: '',
      service: id,
      ...(!editing && s && {
        title: s.name,
        professionalFee: s.price || x.professionalFee || '',
      }),
    }));
  };
  const serviceValue = (item) => item.customerService ? `cs:${item.customerService}` : item.service ? `s:${item.service}` : 'all';
  const serviceOptions = [
    ...services.map((item) => ({
      value: `cs:${item._id}`,
      label: [item.service?.name || 'Assigned service', item.periodLabel, item.firmName || item.gstNumber,
        item.billing ? 'Already billed' : 'Assigned'].filter(Boolean).join(' · '),
    })),
    ...allServices.map((item) => ({
      value: `s:${item._id}`,
      label: [item.name, item.price > 0 && formatMoney(item.price)].filter(Boolean).join(' · '),
    })),
  ];
  const currentService = serviceValue(f);
  const mainServiceOptions = editing && currentService !== 'all' && !serviceOptions.some((item) => item.value === currentService)
    ? [...serviceOptions, { value: currentService, label: sale.service?.name || sale.title }]
    : serviceOptions;
  const pickPartner = (id) => setF((x) => ({ ...x, b2bPartner: id, b2bPercent: partners.find((p) => p._id === id)?.percentage ?? '' }));

  const feeTotal = (item) => (Math.round((Number(item.professionalFee) || 0) * 100) + Math.round((Number(item.govtFee) || 0) * 100)) / 100;
  const total = Math.round([f, ...additionalItems].reduce((sum, item) => sum + feeTotal(item), 0) * 100) / 100;
  const updateItem = (key, changes) => setAdditionalItems((items) => items.map((item) => item.key === key ? { ...item, ...changes } : item));
  const pickItemService = (item, value) => {
    const assigned = services.find((service) => `cs:${service._id}` === value);
    const master = allServices.find((service) => `s:${service._id}` === value);
    const service = assigned?.service || master;
    updateItem(item.key, {
      customerService: assigned?._id || '',
      service: service?._id || '',
      ...(service && { title: [service.name, assigned?.periodLabel].filter(Boolean).join(' · '), professionalFee: service.price || item.professionalFee }),
    });
  };
  const commission = f.b2bPartner ? ((Number(f.professionalFee) || 0) * (Number(f.b2bPercent) || 0)) / 100 : 0;

  const submit = async (e) => {
    e.preventDefault();
    if (customerFormOpen || saving) return;
    setSaving(true);
    try {
      const payload = { ...f, professionalFee: Number(f.professionalFee) || 0, govtFee: Number(f.govtFee) || 0, referralAmount: f.referredBy?.trim() ? Number(f.referralAmount) || 0 : 0 };
      if (!editing && additionalItems.length) {
        payload.additionalItems = additionalItems.map(({ title, service, customerService, professionalFee, govtFee }) =>
          ({ title, service, customerService, professionalFee, govtFee }));
      }
      const createPath = additionalItems.length ? '/sales/batch' : '/sales';
      if (assigning && !canIncentive) delete payload.incentiveMember;
      const data = assigning ? await onCreate(payload) : (await (editing ? api.put(`/sales/${sale._id}`, payload) : api.post(createPath, payload))).data;
      toast.success(data.message);
      onSaved?.(data.data);
      if (!embedded) onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const scheduleTask = async (task) => {
    try {
      const { data: { data: createdTask } } = await api.post('/tasks', task);
      setScheduledTasks((tasks) => [...tasks, createdTask]);
      toast.success('Task scheduled');
      setScheduleOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const taskMembers = [user, ...members.filter((member) =>
    member._id !== user._id && (user.role === 'superadmin' || ((can('tasks', 'create') || can('schedule', 'manage')) && member.role === 'team'))
  )];
  const customerTasks = scheduledTasks.filter((task) => task.client?._id === f.customer);

  if (open && scheduleOpen) {
    return (
      <TaskDialog
        open
        title="Schedule Task"
        type="Team"
        initialData={{ client: f.customer }}
        defaultAssignee={user._id}
        assignableMembers={taskMembers}
        customers={customers}
        lockClient
        onClose={() => setScheduleOpen(false)}
        onSubmit={scheduleTask}
      />
    );
  }

  const fields = (
    <>
      <form id={formId} onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {customerFormOpen ? (
              <div className="space-y-3 rounded-lg border border-zinc-200 p-3">
                <Field label="Customer / business name" required>
                  <Input form="sale-quick-customer" name="businessName" required autoFocus disabled={addingCustomer} />
                </Field>
                <Field label="Mobile number" required>
                  <Input form="sale-quick-customer" name="phone" type="tel" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} required disabled={addingCustomer} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" type="submit" form="sale-quick-customer" loading={addingCustomer}>Add Customer</Button>
                  <Button size="sm" type="button" variant="secondary" onClick={() => setCustomerFormOpen(false)} disabled={addingCustomer}>Cancel</Button>
                </div>
              </div>
          ) : (
            <Field label="Customer" required>
              {preset?.customer || editing ? (
                <Input disabled value={preset?.customerName || customers.find((c) => c._id === f.customer)?.businessName || sale?.customer?.businessName || ''} />
              ) : (
              <SearchSelect width="w-full" options={customers.map((c) => ({ value: c._id, label: c.businessName }))} value={f.customer || 'all'}
                onChange={pickCustomer} allLabel="Select customer…" placeholder="Search customer..."
                addLabel="Add Customer" onAdd={can('customers', 'create') ? () => setCustomerFormOpen(true) : undefined} />
              )}
            </Field>
          )}
          <Field label="Service / Work" hint={assigning ? undefined : serviceHint || 'Search assigned or company services, or choose Other work.'}>
            {assigning ? <Input disabled value={preset.serviceName} /> : <SearchSelect
              width="w-full"
              options={mainServiceOptions}
              value={currentService}
              allLabel="Other work / Custom"
              placeholder="Search services..."
              disabled={!f.customer}
              onChange={(value) => {
                if (value === 'all') setF((x) => ({ ...x, customerService: '', service: '' }));
                else if (value.startsWith('cs:')) pickAssignedService(value.slice(3));
                else pickMasterService(value.slice(2));
              }}
            />}
          </Field>
        </div>
        <FirmSelect gsts={assigning ? preset.gsts : gsts} value={f.gstNumber} onChange={(v) => set('gstNumber', v)} customerName={preset?.customerName || customers.find((c) => c._id === f.customer)?.businessName}
          disabled={assigning || Boolean(services.find((s) => s._id === f.customerService)?.gstNumber)} hint={assigning || services.find((s) => s._id === f.customerService)?.gstNumber ? 'Same firm as the assigned service.' : undefined} />
        <Field label="Work / description" required>
          <Input required value={f.title || ''} onChange={(e) => set('title', e.target.value)} placeholder="e.g. GST filing — October" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Professional fee (₹)"><Input type="number" min="0" step="any" value={f.professionalFee ?? ''} onChange={(e) => set('professionalFee', e.target.value)} placeholder="0" /></Field>
          <Field label="Government fee (₹)" hint="Paid to govt — not your income"><Input type="number" min="0" step="any" value={f.govtFee ?? ''} onChange={(e) => set('govtFee', e.target.value)} placeholder="0" /></Field>
          <Field label="Total"><div className="flex h-9 items-center rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm font-semibold">{formatMoney(feeTotal(f))}</div></Field>
        </div>

        {!editing && (
          <div className="space-y-3">
            {additionalItems.map((item, index) => (
              <div key={item.key} className="space-y-3 rounded-xl border border-zinc-200 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Service {index + 2}</h3>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setAdditionalItems((items) => items.filter(({ key }) => key !== item.key))}>Remove</Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Service / Work">
                    <SearchSelect width="w-full" options={serviceOptions} value={serviceValue(item)}
                      allLabel="Other work / Custom" placeholder="Search services..."
                      disabled={!f.customer} onChange={(value) => pickItemService(item, value)} />
                  </Field>
                  <Field label="Work / description" required>
                    <Input required value={item.title} onChange={(e) => updateItem(item.key, { title: e.target.value })} />
                  </Field>
                  <Field label="Professional fee (₹)"><Input type="number" min="0" step="any" value={item.professionalFee} onChange={(e) => updateItem(item.key, { professionalFee: e.target.value })} /></Field>
                  <Field label="Government fee (₹)"><Input type="number" min="0" step="any" value={item.govtFee} onChange={(e) => updateItem(item.key, { govtFee: e.target.value })} /></Field>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={!f.customer || additionalItems.length >= 99}
                onClick={() => setAdditionalItems((items) => [...items, { key: crypto.randomUUID(), title: '', service: '', customerService: '', professionalFee: '', govtFee: '' }])}>
                + Add service to invoice
              </Button>
              {(embedded ? Boolean(onSchedule) : can('tasks', 'create')) && (
                <Button type="button" size="sm" variant="secondary" disabled={!f.customer || customerFormOpen || saving}
                  onClick={onSchedule || (() => setScheduleOpen(true))}>
                  Schedule now
                </Button>
              )}
              {additionalItems.length > 0 && <p className="text-sm font-semibold">Invoice total {formatMoney(total)}</p>}
            </div>
            {customerTasks.length > 0 && (
              <section className="space-y-2 rounded-xl border border-zinc-200 p-3">
                <h3 className="text-sm font-medium text-zinc-900">Scheduled tasks</h3>
                <ul className="divide-y divide-zinc-100">
                  {customerTasks.map((task) => (
                    <li key={task._id} className="py-2 first:pt-0 last:pb-0">
                      <p className="break-words text-sm font-medium text-zinc-900">{task.title}</p>
                      <p className="text-xs text-zinc-600">
                        {[task.assignedTo?.name, formatDate(task.dueDate), task.taskTime].filter(Boolean).join(' · ')}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sale date" required><Input type="date" required value={f.saleDate || ''} onChange={(e) => set('saleDate', e.target.value)} /></Field>
          <Field label="Sold by" hint="Credited for incentive">
            <Select value={f.soldBy || ''} onChange={(e) => set('soldBy', e.target.value)}>
              <option value="">—</option>
              {members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
            </Select>
          </Field>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="B2B partner" className="sm:col-span-2">
              <Select value={f.b2bPartner || ''} onChange={(e) => pickPartner(e.target.value)}>
                <option value="">No partner</option>
                {partners.map((p) => <option key={p._id} value={p._id}>{p.name}{p.firmName ? ` — ${p.firmName}` : ''} ({p.percentage}%)</option>)}
              </Select>
            </Field>
            <Field label="Partner %"><Input type="number" min="0" max="100" step="any" disabled={!f.b2bPartner} value={f.b2bPercent ?? ''} onChange={(e) => set('b2bPercent', e.target.value)} /></Field>
          </div>
          {f.b2bPartner && <p className="mt-2 text-xs text-zinc-500">Partner commission: <b>{formatMoney(commission)}</b> ({f.b2bPercent || 0}% of professional fee)</p>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Referred by (person)"><Input value={f.referredBy || ''} onChange={(e) => set('referredBy', e.target.value)} placeholder="Name, if a person referred it" /></Field>
            <Field label="Amount for referral person (₹)"><Input type="number" min="0" step="any" disabled={!f.referredBy?.trim()} value={f.referralAmount ?? ''} onChange={(e) => set('referralAmount', e.target.value)} /></Field>
          </div>
        </div>

        {!editing && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Received now (₹)" hint="Optional — record a payment with the sale"><Input type="number" min="0" max={total} step="any" value={f.receivedNow ?? ''} onChange={(e) => set('receivedNow', e.target.value)} placeholder="0" /></Field>
            <Field label="Mode">
              <Select value={f.receivedMode} onChange={(e) => set('receivedMode', e.target.value)} disabled={!Number(f.receivedNow)}>{PAY_MODES.map((m) => <option key={m}>{m}</option>)}</Select>
            </Field>
            <BankSelect label="Received in" value={f.receivedBank} onChange={(v) => set('receivedBank', v)} disabled={!Number(f.receivedNow)} className="sm:col-span-2" />
          </div>
        )}
        {canIncentive && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Incentive to member">
            <Select value={f.incentiveMember || ''} onChange={(event) => {
              setIncentiveEdited(false);
              setF((current) => ({ ...current, incentiveMember: event.target.value, incentive: '' }));
            }}>
              <option value="">No incentive</option>
              {members.map((member) => <option key={member._id} value={member._id}>{member.name}</option>)}
            </Select>
          </Field>
          <Field label="Incentive (₹)">
            <Input type="number" min="0" step="any" disabled={!f.incentiveMember} value={f.incentive ?? ''} onChange={(event) => { setIncentiveEdited(true); set('incentive', event.target.value); }} />
          </Field>
        </div>}
        <Field label="Notes"><Textarea rows={2} value={f.notes || ''} onChange={(e) => set('notes', e.target.value)} /></Field>
      </form>
      {customerFormOpen && <form id="sale-quick-customer" onSubmit={addCustomer} />}
    </>
  );

  if (embedded) return fields;

  return (
    <Modal open={open} onClose={addingCustomer || saving ? () => {} : onClose} size="lg" scroll title={editing ? `Edit Sale ${sale.saleNo}` : invoiceMode ? 'Create Invoice' : 'New Sale'} footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={addingCustomer || saving}>{assigning ? 'Back' : 'Cancel'}</Button>
        <Button type="submit" form={formId} loading={saving} disabled={customerFormOpen}>{assigning ? 'Assign & add sale' : editing ? 'Save Changes' : invoiceMode ? 'Create Invoice' : 'Create Sale'}</Button>
      </>
    }>
      {fields}
    </Modal>
  );
}
