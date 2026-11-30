import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function useQuickAdd(allowed) {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('quickAdd') !== '1') return;
    params.delete('quickAdd');
    navigate({ search: params.toString(), hash: location.hash }, { replace: true });
    if (allowed) setOpen(true);
  }, [allowed, location.search, location.hash, navigate]);

  return [open && allowed, setOpen];
}
