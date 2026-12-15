/*
import { useState } from 'react';
import Button from './ui/Button';
import Modal from './ui/Modal';

export default function DeleteCustomersModal({ count, onClose, onConfirm, loading }) {
  const [mode, setMode] = useState('');
  return (
    <Modal
      open
      title={`Delete ${count} customer${count === 1 ? '' : 's'}?`}
      onClose={() => { if (!loading) onClose(); }}
      footer={<>
        <Button variant="secondary" disabled={loading} onClick={onClose}>Cancel</Button>
        <Button variant="danger" disabled={!mode} loading={loading} onClick={() => onConfirm(mode)}>Confirm delete</Button>
      </>}
    >
      <fieldset disabled={loading} className="space-y-3 text-sm">
        <legend className="mb-3 text-zinc-600">Choose what to permanently delete.</legend>
        <label className="flex items-start gap-2 rounded-lg border border-zinc-200 p-3">
          <input type="radio" name="customer-delete-mode" value="customer" checked={mode === 'customer'} onChange={() => setMode('customer')} className="mt-1" />
          <span><strong className="block">Customer records only</strong>Linked records, including sales and payments, stay in the database.</span>
        </label>
        <label className="flex items-start gap-2 rounded-lg border border-zinc-200 p-3">
          <input type="radio" name="customer-delete-mode" value="all" checked={mode === 'all'} onChange={() => setMode('all')} className="mt-1" />
          <span><strong className="block">Customers and all linked data</strong>Also deletes sales, payments, invoices, GST filings, services, tasks, and other linked records.</span>
        </label>
      </fieldset>
    </Modal>
  );
}
*/
