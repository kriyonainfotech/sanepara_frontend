import { useState } from 'react';
import toast from 'react-hot-toast';
import { api, errorMessage } from '../lib/api';
import { formatMoney, localToday } from '../lib/format';
import Badge from './ui/Badge';
import Button from './ui/Button';
import Modal from './ui/Modal';
import { Field, Input } from './ui/Field';

export function BillingCell({ row, onBill }) {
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

export function FilingFeeDialog({ row, onClose, onSaved }) {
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

