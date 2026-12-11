import { createContext, useContext, useEffect, useState } from 'react';
import { api, setUnauthorizedHandler } from '../api/client.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore the session after a page refresh.
  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    api('/auth/me')
      .then(({ user }) => setUser(user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
  };

  /** mode is 'login' or 'register' */
  const authenticate = async (mode, fields) => {
    const { user } = await api(`/auth/${mode}`, { method: 'POST', body: fields });
    setUser(user);
  };

  return (
    <AuthContext.Provider value={{ user, loading, authenticate, logout }}>{children}</AuthContext.Provider>
  );
}
