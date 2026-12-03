import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, Upload } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { downloadCsv, readFile } from '../lib/sheet';
import Button from './ui/Button';
import Modal from './ui/Modal';

const SAMPLE = [
  ['Customer Name', 'GSTIN', 'Firm Name', 'Return Type'],
  ['Shree Ganesh Traders', '24ABCDE1234F1Z5', 'Shree Ganesh Traders - Gujarat', 'Monthly'],
  ['Shree Ganesh Traders', '27FGHIJ5678K1Z2', 'Shree Ganesh Traders - Maharashtra', 'Quarterly (QRMP)'],
];
const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

function parseRows(sheet) {
  const aliases = { customer: ['customername', 'customer', 'client'], gstNumber: ['gstin', 'gstnumber', 'gstno'], firmName: ['firmname', 'businessname', 'business', 'tradename'], returnType: ['returntype', 'filingtype', 'gstreturn'] };
  const headerAt = sheet.findIndex((row) => row.some((cell) => aliases.customer.includes(norm(cell))));
  if (headerAt < 0) throw new Error('Use the sample headings: Customer Name, GSTIN, Return Type.');
  const columns = {};
  sheet[headerAt].forEach((cell, i) => {
    const key = Object.keys(aliases).find((name) => aliases[name].includes(norm(cell)));
    if (key && columns[key] === undefined) columns[key] = i;
  });
  if (columns.customer === undefined || columns.gstNumber === undefined) throw new Error('Customer Name and GSTIN columns are required.');
  return sheet.slice(headerAt + 1).map((row, i) => ({ row: headerAt + i + 2, customer: row[columns.customer], gstNumber: row[columns.gstNumber], firmName: columns.firmName === undefined ? '' : row[columns.firmName], returnType: columns.returnType === undefined ? 'Monthly' : row[columns.returnType] || 'Monthly' })).filter((row) => row.customer || row.gstNumber);
}

export default function ImportGstFilingsModal({ open, onClose, onImported }) {
  const fileRef = useRef(null);
  const [rows, setRows] = useState(null);
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setRows(null); setResults(null); } }, [open]);

  const selectFile = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const parsed = parseRows(await readFile(file));
      const { data } = await api.post('/gst-filing/import', { rows: parsed, dryRun: true });
      setRows(parsed);
      setResults(data);
    } catch (error) {
      toast.error(error.response ? errorMessage(error) : error.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const importRows = async () => {
    setBusy(true);
    try {
      const { data } = await api.post('/gst-filing/import', { rows });
      toast.success(data.message);
      onImported();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return <Modal open={open} onClose={onClose} title="Import Running GST File" description="One row per GSTIN. A customer with multiple GSTINs can appear on multiple rows." footer={<><Button variant="secondary" onClick={onClose}>Close</Button>{rows && <Button onClick={importRows} loading={busy} disabled={!results?.counts.ok}>Import {results?.counts.ok || 0} rows</Button>}</>}>
    <div className="space-y-4">
      <div className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-700">
        <p className="font-medium">Excel example · one row per GSTIN</p>
        <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{SAMPLE[0].map((heading) => <th key={heading} className="border-b px-2 py-1">{heading}</th>)}</tr></thead><tbody>{SAMPLE.slice(1).map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j} className="border-b px-2 py-1">{value}</td>)}</tr>)}</tbody></table></div>
        <p className="mt-2 text-xs text-zinc-500">Save as .xlsx or .csv. GSTIN must already be saved under that customer in Customers → Edit.</p>
      </div>
      <div className="flex flex-wrap gap-2"><Button variant="secondary" icon={Download} onClick={() => downloadCsv(SAMPLE, 'running-gst-import-sample.csv')}>Download sample</Button><Button icon={Upload} onClick={() => fileRef.current?.click()} loading={busy}>Choose Excel / CSV</Button><input ref={fileRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={(event) => selectFile(event.target.files?.[0])} /></div>
      {results && <div className="text-sm"><p>{results.counts.ok} ready · {results.counts.duplicate} already added · {results.counts.error} need fixing</p><div className="mt-2 max-h-48 overflow-auto rounded border">{results.results.map((row) => <div key={row.row} className="border-b px-3 py-2 text-xs"><span className="font-medium">Row {row.row}: {row.customer} · {row.firmName || 'No firm name'} · {row.gstNumber}</span><span className={row.status === 'ok' ? 'ml-2 text-emerald-700' : 'ml-2 text-rose-700'}>{row.message}</span></div>)}</div></div>}
    </div>
  </Modal>;
}
