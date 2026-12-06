import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as authService from '../services/authService';
import api from '../lib/axios';
import { toast } from '../utils/toast';

const AuthContext = createContext({
  user: null,
  shop: null,
  loading: true,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  syncShop: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [shop, setShop] = useState(() => {
    try {
      const cached = localStorage.getItem('jewellosoft_shop_info');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const syncShop = useCallback(async () => {
    try {
      const res = await api.get('/accounts/shop/current/');
      if (res.data) {
        setShop(res.data);
        localStorage.setItem('jewellosoft_shop_info', JSON.stringify(res.data));
<<<<<<< HEAD
=======
        // Sync hallmark_value to localStorage for billing module
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
        if (res.data.hallmark_value) {
          localStorage.setItem('jewellosoft_hallmark_value', res.data.hallmark_value);
        }
      }
    } catch (err) {
<<<<<<< HEAD
      console.warn('[AuthContext] Shop sync failed:', err?.message);
      if (err.response?.status === 401 || err.response?.status === 404) {
        setShop(null);
        localStorage.removeItem('jewellosoft_shop_info');
=======
      if (err.response?.status === 404) {
        // Only clear if 404 and no cached shop
        const cached = localStorage.getItem('jewellosoft_shop_info');
        if (!cached) setShop(null);
      } else {
        console.warn('[AuthContext] Shop sync failed:', err?.message);
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
      }
    }
  }, []);

  // ── Bootstrap: check existing local session ───
  const checkSession = useCallback(async () => {
    const token = localStorage.getItem('access_token');
    if (!token) {
      setUser(null);
      setShop(null);
      authService.clearAuthStorage();
      setLoading(false);
      return;
    }

    try {
      const res = await api.get('/accounts/auth/me/');
      if (res.data?.user) {
        setUser(res.data.user);
        if (res.data.shop) {
          setShop(res.data.shop);
          localStorage.setItem('jewellosoft_shop_info', JSON.stringify(res.data.shop));
          if (res.data.shop.hallmark_value) {
            localStorage.setItem('jewellosoft_hallmark_value', res.data.shop.hallmark_value);
          }
        } else {
          await syncShop();
        }
      } else {
        throw new Error('Invalid session response');
      }
    } catch (err) {
      console.warn('Session expired or invalid:', err?.message);
      authService.clearAuthStorage();
      setUser(null);
      setShop(null);
    } finally {
      setLoading(false);
    }
  }, [syncShop]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  // ── Backend-Driven Login ──────────────────────────────────────
  const login = useCallback(async (email, password) => {
    try {
      setLoading(true);
      const data = await authService.signIn(email, password);

      const userData = data.user || { email, is_offline: true };
      setUser(userData);
      if (data.shop) {
        localStorage.setItem('jewellosoft_shop_info', JSON.stringify(data.shop));
      }

      if (data.shop) {
        localStorage.setItem('jewellosoft_shop_info', JSON.stringify(data.shop));
        if (data.shop.hallmark_value) {
          localStorage.setItem('jewellosoft_hallmark_value', data.shop.hallmark_value);
        }
      }

      if (data.warning) {
        toast.warning(data.warning);
      }

      return data;
    } catch (err) {
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Backend-Driven Registration ───────────────────────────────
  const register = useCallback(async (email, password, metadata) => {
    try {
      setLoading(true);
      const data = await authService.signUp(email, password, metadata);
      const needsEmailConfirmation = !!data.needs_email_confirmation;

      if (needsEmailConfirmation) {
        setLoading(false);
        return { needsEmailConfirmation: true };
      }

      const userData = data.user || { email, is_offline: true };
      setUser(userData);
      setShop(data.shop || null);

      if (data.shop) {
        localStorage.setItem('jewellosoft_shop_info', JSON.stringify(data.shop));
<<<<<<< HEAD
        if (data.shop.hallmark_value) {
          localStorage.setItem('jewellosoft_hallmark_value', data.shop.hallmark_value);
        }
=======
      }

      if (data.shop?.hallmark_value) {
        localStorage.setItem('jewellosoft_hallmark_value', data.shop.hallmark_value);
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
      }

      return { needsEmailConfirmation: false };
    } catch (err) {
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    authService.clearAuthStorage();
    setUser(null);
    setShop(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, shop, loading, login, register, logout, syncShop }}>
      {children}
    </AuthContext.Provider>
  );
}
