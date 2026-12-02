import { createContext, useCallback, useContext, useEffect, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AuthMeDto,
  AuthUserDto,
  DataResponse,
  LoginInput,
  UpdatePreferencesInput,
} from '@nexus/shared';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { useTheme } from '@/hooks/use-theme';

interface AuthContextValue {
  session: AuthMeDto | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<AuthMeDto>;
  logout: () => Promise<void>;
  updatePreferences: (input: UpdatePreferencesInput) => Promise<AuthUserDto>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_QUERY_KEY = ['auth', 'me'] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { setThemePreference } = useTheme();

  const meQuery = useQuery<AuthMeDto | null>({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async () => {
      try {
        const res = await apiRequest<DataResponse<AuthMeDto>>('/auth/me');
        return res.data;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  useEffect(() => {
    const pref = meQuery.data?.user.themePreference;
    if (pref) {
      setThemePreference(pref);
    }
  }, [meQuery.data?.user.themePreference, setThemePreference]);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthMeDto> => {
      const res = await apiRequest<DataResponse<AuthMeDto>>('/auth/login', {
        method: 'POST',
        body: input,
        skipRefresh: true,
      });
      queryClient.setQueryData(AUTH_QUERY_KEY, res.data);
      setThemePreference(res.data.user.themePreference);
      return res.data;
    },
    [queryClient, setThemePreference],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest<void>('/auth/logout', { method: 'POST', skipRefresh: true });
    } finally {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.clear();
    }
  }, [queryClient]);

  const updatePreferences = useCallback(
    async (input: UpdatePreferencesInput): Promise<AuthUserDto> => {
      const res = await apiRequest<DataResponse<AuthUserDto>>('/auth/preferences', {
        method: 'PATCH',
        body: input,
      });
      queryClient.setQueryData<AuthMeDto | null>(AUTH_QUERY_KEY, (prev) =>
        prev ? { ...prev, user: res.data } : prev,
      );
      if (input.themePreference) {
        setThemePreference(input.themePreference);
      }
      return res.data;
    },
    [queryClient, setThemePreference],
  );

  const refreshSession = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        session: meQuery.data ?? null,
        isLoading: meQuery.isLoading,
        login,
        logout,
        updatePreferences,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  }
  return ctx;
}
