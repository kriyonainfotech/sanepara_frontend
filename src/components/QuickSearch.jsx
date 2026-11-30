import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { navFor } from '../lib/nav';
import Modal from './ui/Modal';
import { Input } from './ui/Field';

export default function QuickSearch({ onClose }) {
  const auth = useAuth();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState(null);
  const term = query.trim();
  const searchCustomers = auth.can('customers', 'view') && term.length > 0;
  const pages = navFor(auth).flatMap(({ items }) => items)
    .filter(({ label, ready }) => ready && label.toLowerCase().includes(term.toLowerCase()));

  useEffect(() => {
    if (!searchCustomers) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/customers', {
          params: { q: term, limit: 8 },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setResult({ term, customers: data.customers });
      } catch {
        if (!controller.signal.aborted) setResult({ term, error: true });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchCustomers, term]);

  const matches = result?.term === term ? result : null;
  const resultClass = 'flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-100';

  return (
    <Modal open onClose={onClose} title="Search" scroll>
      <Input
        autoFocus
        type="search"
        aria-label="Search CRM"
        placeholder={auth.can('customers', 'view') ? 'Search pages, customers, phone or GSTIN' : 'Search pages'}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="mt-4 space-y-4">
        {searchCustomers && (
          <section>
            <h3 className="px-3 text-xs font-medium text-zinc-500">Customers</h3>
            {matches?.customers?.map((customer) => (
              <Link key={customer._id} to={`/customers/${customer._id}`} onClick={onClose} className={resultClass}>
                <span className="min-w-0 flex-1 truncate">{customer.businessName || customer.contactPerson}</span>
                <span className="text-xs text-zinc-500">{customer.phone}</span>
              </Link>
            ))}
            {(!matches || matches.error || !matches.customers.length) && (
              <p role="status" className="px-3 py-2 text-sm text-zinc-500">
                {!matches ? 'Searching…' : matches.error ? 'Customer search is unavailable.' : 'No matching customers.'}
              </p>
            )}
          </section>
        )}
        <section>
          <h3 className="px-3 text-xs font-medium text-zinc-500">Pages</h3>
          {pages.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} onClick={onClose} className={resultClass}>
              <Icon className="h-4 w-4 shrink-0" /> {label}
            </Link>
          ))}
          {!pages.length && <p className="px-3 py-2 text-sm text-zinc-500">No matching pages.</p>}
        </section>
      </div>
    </Modal>
  );
}
