"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { ApiError, apiClient } from "./api-client";
import type {
  LoginPayload,
  SignupPayload,
  UserProfile,
  UserProfileUpdatePayload,
} from "./types";

const TOKEN_STORAGE_KEY = "twiggy_genie_token";

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  backendOffline: boolean;
  signup: (payload: SignupPayload) => Promise<UserProfile>;
  login: (payload: LoginPayload) => Promise<UserProfile>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  updateProfile: (payload: UserProfileUpdatePayload) => Promise<UserProfile>;
  retryConnection: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [backendOffline, setBackendOffline] = useState(false);

  const hydrateSession = useCallback(async (storedToken: string | null) => {
    if (!storedToken) {
      setToken(null);
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const profile = await apiClient.getProfile(storedToken);
      setToken(storedToken);
      setUser(profile);
      setBackendOffline(false);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 0) {
        setBackendOffline(true);
        setToken(storedToken);
      } else {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const stored = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    void hydrateSession(stored);
  }, [hydrateSession]);

  const signup = useCallback(async (payload: SignupPayload) => {
    const res = await apiClient.signup(payload);
    window.localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    setToken(res.token);
    setUser(res.profile);
    setBackendOffline(false);
    return res.profile;
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await apiClient.login(payload);
    window.localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    setToken(res.token);
    setUser(res.profile);
    setBackendOffline(false);
    return res.profile;
  }, []);

  const logout = useCallback(() => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    const profile = await apiClient.getProfile(token);
    setUser(profile);
    setBackendOffline(false);
  }, [token]);

  const updateProfile = useCallback(
    async (payload: UserProfileUpdatePayload) => {
      if (!token) {
        throw new ApiError(401, "NOT_AUTHENTICATED", "Please log in first.");
      }
      const updated = await apiClient.updateProfile(token, payload);
      setUser(updated);
      setBackendOffline(false);
      return updated;
    },
    [token]
  );

  const retryConnection = useCallback(async () => {
    setIsLoading(true);
    const stored = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (stored) {
      await hydrateSession(stored);
    } else {
      try {
        await apiClient.checkHealth();
        setBackendOffline(false);
      } catch {
        setBackendOffline(true);
      } finally {
        setIsLoading(false);
      }
    }
  }, [hydrateSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      backendOffline,
      signup,
      login,
      logout,
      refreshProfile,
      updateProfile,
      retryConnection,
    }),
    [
      user,
      token,
      isLoading,
      backendOffline,
      signup,
      login,
      logout,
      refreshProfile,
      updateProfile,
      retryConnection,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
