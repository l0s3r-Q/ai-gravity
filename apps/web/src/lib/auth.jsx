import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearToken, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await api.get('/auth/me');
      setUser(data.user);
      setLoading(false);
      return data.user;
    } catch {
      clearToken();
      setUser(null);
      setLoading(false);
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUnauthorized = () => {
      clearToken();
      setUser(null);
    };
    window.addEventListener('ag:unauthorized', onUnauthorized);
    return () => window.removeEventListener('ag:unauthorized', onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (account, password) => {
    const data = await api.post('/auth/login', { account, password });
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const data = await api.post('/auth/register', payload);
    setToken(data.token);
    setUser(data.user);
    return data;
  }, []);

  const loginWithToken = useCallback(async (token) => {
    setToken(token);
    const data = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const data = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({ user, setUser, loading, login, register, loginWithToken, logout, refresh, refreshUser }),
    [user, loading, login, register, loginWithToken, logout, refresh, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
