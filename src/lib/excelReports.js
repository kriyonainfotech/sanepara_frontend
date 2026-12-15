import { api } from './api';

const day = (value) => value ? new Date(`${value}T00:00:00Z`) : '';
const customerAddedDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' });
const amount = (value) => Number(value) || 0;

async function reportData(path, params, fallback) {
  try {
    return (await api.get(path, { params })).data;
  } catch (error) {
    const { status, data } = error.response || {};
    // Older servers route /export through /:id or their generic 404 handler.
    if ((status === 400 && data?.message === 'Invalid id') || (status === 404 && data?.message === 'Route not found')) {
      return fallback();
    }
    throw error;
  }
}

async function customerPages(params) {
  const getPage = async (page) => (await api.get('/customers', { params: { ...params, page, limit: 100 } })).data;
  const first = await getPage(1);
  const customers = [...first.customers];
  for (let page = 2; page <= first.pages; page += 1) {
    const next = await getPage(page);
    if (next.total !== first.total) throw new Error('Client list changed during export. Try again.');
    customers.push(...next.customers);
  }
  if (new Set(customers.map(({ _id }) => _id)).size !== first.total) {
    throw new Error('Client list changed during export. Try again.');
  }
  return { customers };
}

async function salesPages(params) {
  const result = (await api.get('/sales', { params })).data;
  if (result.data.length < 1000) return result;
  if (result.from === result.to) throw new Error('Restart the API to export this day with 1,000 or more sales.');

  const from = day(result.from).getTime();
  const to = day(result.to).getTime();
  const dayMs = 86400000;
  const midpoint = from + Math.floor((to - from) / dayMs / 2) * dayMs;
  const dateKey = (time) => new Date(time).toISOString().slice(0, 10);
  const filters = { ...params, month: undefined, allPending: undefined, all: undefined };
  const newer = await salesPages({ ...filters, from: dateKey(midpoint + dayMs), to: result.to });
  const older = await salesPages({ ...filters, from: result.from, to: dateKey(midpoint) });
  return { data: [...newer.data, ...older.data] };
}

export async function clientExcelReport(params) {
  const { customers } = await reportData('/customers/export', params, () => customerPages(params));
  return [
    {
      name: 'Clients',
      headers: ['Client', 'Contact person', 'Mobile', 'Email', 'Address', 'GST numbers', 'Referred by', 'Added by', 'Added date'],
      rows: customers.map((client) => [
        client.businessName, client.contactPerson, client.phone, client.email, client.address,
        client.gsts?.map(({ gstNumber }) => gstNumber).join(', ') || client.gstNumber,
        client.referredByPartner?.name || client.referredBy, client.addedBy?.name,
        client.createdAt ? day(customerAddedDay.format(new Date(client.createdAt))) : '',
      ]),
    },
    {
      name: 'GST registrations',
      headers: ['Client', 'GST number', 'Firm name', 'Owner', 'Registered address'],
      rows: customers.flatMap((client) => {
        const registrations = client.gsts?.length ? client.gsts : client.gstNumber ? [{ gstNumber: client.gstNumber }] : [];
        return registrations.map((gst) => [client.businessName, gst.gstNumber, gst.firmName, gst.ownerName, gst.address]);
      }),
    },
  ];
}

export async function salesExcelReport(params) {
  const { data: sales } = await reportData('/sales/export', params, () => salesPages(params));
  return [{
    name: 'Sales',
    headers: ['Sale number', 'Sale date', 'Client', 'Mobile', 'Firm', 'GST number', 'Service', 'Work description', 'Professional fee (₹)', 'Government fee (₹)', 'Total (₹)', 'Received (₹)', 'Discount (₹)', 'Outstanding (₹)', 'Status', 'Sold by', 'B2B partner', 'B2B commission (₹)', 'Referred by', 'Referral fee (₹)', 'Notes'],
    rows: sales.map((sale) => [
      sale.saleNo, day(sale.saleDate), sale.customer?.businessName, sale.customer?.phone, sale.firmName, sale.gstNumber, sale.service?.name, sale.title,
      amount(sale.professionalFee), amount(sale.govtFee), amount(sale.totalAmount), amount(sale.receivedAmount), amount(sale.discountAmount), amount(sale.balance),
      sale.status, sale.soldBy?.name, sale.b2bPartner?.name, amount(sale.b2bCommission), sale.referredBy, amount(sale.referralAmount), sale.notes,
    ]),
  }];
}

export async function collectionExcelReport(month, date) {
  const { data: { settings, days, totals, goals } } = await api.get('/collection', { params: { month } });
  const heads = settings.heads || [];
  const shown = date ? days.filter((entry) => entry.date === date) : days;
  const { data: payments } = await reportData('/collection/export', { month, date: date || undefined }, async () => {
    const dates = shown.filter((entry) => entry.payments > 0).map((entry) => entry.date).sort();
    const details = [];
    for (let index = 0; index < dates.length; index += 6) {
      const results = await Promise.all(dates.slice(index, index + 6).map(async (paymentDate) => {
        const { data } = await api.get('/collection/day', { params: { date: paymentDate } });
        return data.data.map((payment) => ({ ...payment, date: paymentDate }));
      }));
      details.push(...results.flat());
    }
    return { data: details };
  });
  const summary = (entry) => [
    amount(entry.sales), amount(entry.collection), amount(entry.govt), amount(entry.net),
    ...heads.map((_, index) => amount(entry.heads[index])),
    amount(entry.saving), amount(entry.limit), amount(entry.expense), amount(entry.remaining),
  ];
  return [
    {
      name: 'Daily summary',
      headers: ['Date', 'Sales (₹)', 'Collection (₹)', 'Government fee (₹)', 'Net collection (₹)', ...heads.map((head) => `${head.name} (${head.percent}%)`), 'Saving (₹)', 'Expense limit (₹)', 'Expenses (₹)', 'Remaining (₹)'],
      rows: [
        ...shown.map((entry) => [day(entry.date), ...summary(entry)]),
        ...(!date ? [['Month total', ...summary({ ...totals, sales: goals.sales })]] : []),
      ],
    },
    {
      name: 'Payments',
      headers: ['Payment date', 'Receipt', 'Client', 'Mobile', 'Sale number', 'Work description', 'Firm', 'GST number', 'Mode', 'Bank / cash account', 'Reference', 'Received by', 'Received (₹)', 'Government fee (₹)', 'Professional fee (₹)', 'Discount (₹)', 'B2B partner', 'Referred by', 'Notes'],
      rows: payments.map((payment) => [
        day(payment.date), payment.receipt, payment.customer?.businessName, payment.customer?.phone,
        payment.sale?.saleNo, payment.sale?.title, payment.sale?.firmName, payment.sale?.gstNumber,
        payment.mode, payment.bank?.name, payment.reference, payment.receivedBy?.name,
        amount(payment.amount), amount(payment.govtPart), amount(payment.professionalPart), amount(payment.discount),
        payment.sale?.b2bPartner?.name, payment.sale?.referredBy, payment.note,
      ]),
    },
  ];
}
