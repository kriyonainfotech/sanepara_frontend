import { useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { errorMessage } from '../lib/api';
import Button from './ui/Button';

export default function ExcelReportButton({ label, load, filename }) {
  const [loading, setLoading] = useState(false);
  async function exportReport() {
    setLoading(true);
    try {
      const [sheets, { downloadWorkbook }] = await Promise.all([load(), import('../lib/xlsx')]);
      downloadWorkbook(sheets, filename);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }
  return <Button type="button" variant="secondary" icon={Download} loading={loading} onClick={exportReport}>{label}</Button>;
}
