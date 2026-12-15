import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, TOKEN_KEY } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (signal) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;
    const { data } = await api.get('/auth/me', { signal, timeout: 5000 });
    if (signal?.aborted || token !== localStorage.getItem(TOKEN_KEY)) return;
    setUser(data.user);
    setPermissions(data.permissions || {});
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return setLoading(false);
    const controller = new AbortController();
    let retryTimer;
    const restore = async (canRetry) => {
      try {
        await refresh(controller.signal);
      } catch (err) {
        if (controller.signal.aborted) return;
        const status = err.response?.status;
        if (canRetry && (!status || status >= 500)) {
          retryTimer = setTimeout(() => restore(false), 800);
          return;
        }
      }
      if (!controller.signal.aborted) setLoading(false);
    };
    restore(true);
    return () => {
      controller.abort();
      clearTimeout(retryTimer);
    };
  }, [refresh]);

  // Check permissions and recover a saved session after a temporary outage.
  useEffect(() => {
    const controller = new AbortController();
    const reconnect = () => refresh(controller.signal).catch(() => {});
    window.addEventListener('focus', reconnect);
    window.addEventListener('online', reconnect);
    return () => {
      controller.abort();
      window.removeEventListener('focus', reconnect);
      window.removeEventListener('online', reconnect);
    };
  }, [refresh]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem(TOKEN_KEY, data.token);
    setPermissions(data.permissions || {});
    setUser(data.user);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setPermissions({});
  };

  const isSuperAdmin = user?.role === 'superadmin';
  const can = useCallback(
    (module, action = 'view') => isSuperAdmin || Boolean(permissions[module]?.includes(action)),
    [isSuperAdmin, permissions]
  );

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh, can, isSuperAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
