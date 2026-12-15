import { create } from "zustand";
import { resolveApiBase } from "@/lib/http-client";
import { clearFrontendQueryCache } from "@/lib/query-client";
import { disconnectGlobalSocket } from "@/lib/hooks/useSocket";
import { useSubscriptionStore } from "@/lib/store/useSubscriptionStore";
import {
  SESSION_EXPIRED_EVENT,
  SESSION_WINDOW_SECONDS,
  TOKEN_REFRESHED_EVENT,
  clearClientSessionStorage,
  syncSessionCookie,
} from "@/lib/auth-redirect";

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  fullName: string;
  name?: string;
  role?: string;
  institution?: string;
  department?: string;
  graduation?: string;
  headline?: string;
  bio?: string;
  photo?: string | null;
  orcid?: string;
  researchInterests?: Array<{ id: string; name: string; slug: string }> | string[];
  interests?: string[];
  topics?: string[];
  onboardingCompleted?: boolean;
}

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  setAuth: (user: UserProfile, token: string) => void;
  setUser: (user: UserProfile) => void;
  updateUser: (patch: Partial<UserProfile>) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => {
  let initialToken: string | null = null;
  let initialUser: UserProfile | null = null;

  if (typeof window !== "undefined") {
    const expiry = localStorage.getItem("cambium_session_expiry");
    const isExpired = expiry ? Date.now() > Number(expiry) : false;

    if (isExpired) {
      clearClientSessionStorage();
    } else {
      initialToken =
        localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
      const storedUser = localStorage.getItem("cambium_user");
      if (storedUser) {
        try {
          initialUser = JSON.parse(storedUser);
          if (initialUser && (initialUser.fullName === "Verified Scholar" || initialUser.name === "Verified Scholar")) {
            initialUser.fullName = initialUser.email && !initialUser.email.includes("scholar@cambium")
              ? initialUser.email.split("@")[0]
              : "Scholar";
            initialUser.name = initialUser.fullName;
          }
        } catch {
          initialUser = null;
        }
      }
    }
  }

  return {
    user: initialUser,
    token: initialToken,
    isAuthenticated: Boolean(initialToken),
    setAuth: (user, token) => {
      const sanitizedUser: UserProfile = user
        ? {
            ...user,
            fullName: user.fullName || user.name || user.username || "Scholar",
            name: user.name || user.fullName || user.username || "Scholar",
          }
        : ({} as UserProfile);

      if (typeof window !== "undefined") {
        // Purge any prior account's cached state before storing the new session
        clearClientSessionStorage();
        clearFrontendQueryCache();
        disconnectGlobalSocket();
        useSubscriptionStore.getState().resetSubscriptionState();

        localStorage.setItem("cambium_token", token);
        localStorage.setItem("cambium_access_token", token);
        localStorage.setItem("cambium_user", JSON.stringify(sanitizedUser));
        localStorage.setItem("cambium_session_expiry", String(Date.now() + SESSION_WINDOW_SECONDS * 1000));
        syncSessionCookie(token, SESSION_WINDOW_SECONDS);
      }
      set({ user: sanitizedUser, token, isAuthenticated: true });
    },
    setUser: (user) => {
      const sanitizedUser: UserProfile = user
        ? {
            ...user,
            fullName: user.fullName || user.name || user.username || "Scholar",
            name: user.name || user.fullName || user.username || "Scholar",
          }
        : ({} as UserProfile);

      if (typeof window !== "undefined") {
        localStorage.setItem("cambium_user", JSON.stringify(sanitizedUser));
      }
      set((state) => ({
        user: sanitizedUser,
        isAuthenticated: Boolean(sanitizedUser && (state.token || typeof window === "undefined" || localStorage.getItem("cambium_token"))),
      }));
    },
    updateUser: (patch) => {
      set((state) => {
        if (!state.user) return state;
        const updated: UserProfile = { ...state.user, ...patch };
        if (typeof window !== "undefined") {
          localStorage.setItem("cambium_user", JSON.stringify(updated));
        }
        return { user: updated };
      });
    },
    logout: () => {
      if (typeof window !== "undefined") {
        const activeToken =
          localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
        // Best-effort backend session revocation (blacklists JWT & clears HttpOnly refresh cookie)
        fetch(`${resolveApiBase()}/auth/logout`, {
          method: "POST",
          credentials: "include",
          headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
        }).catch(() => {});

        clearClientSessionStorage();
        clearFrontendQueryCache();
        disconnectGlobalSocket();
        useSubscriptionStore.getState().resetSubscriptionState();
      }
      set({ user: null, token: null, isAuthenticated: false });
    },
  };
});

if (typeof window !== "undefined" && !(window as unknown as Record<string, boolean>).__cambiumAuthSynced) {
  (window as unknown as Record<string, boolean>).__cambiumAuthSynced = true;

  window.addEventListener(TOKEN_REFRESHED_EVENT, (evt: Event) => {
    const detail = (evt as CustomEvent<{ token?: string; user?: UserProfile }>).detail;
    if (!detail?.token) return;
    useAuthStore.setState((state) => {
      const nextUser = detail.user
        ? {
            ...detail.user,
            fullName: detail.user.fullName || detail.user.name || detail.user.username || "Scholar",
            name: detail.user.name || detail.user.fullName || detail.user.username || "Scholar",
          }
        : state.user;
      if (nextUser) {
        localStorage.setItem("cambium_user", JSON.stringify(nextUser));
      }
      return {
        token: detail.token!,
        user: nextUser,
        isAuthenticated: true,
      };
    });
  });

  window.addEventListener(SESSION_EXPIRED_EVENT, () => {
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
  });

  window.addEventListener("storage", (evt: StorageEvent) => {
    if (evt.key !== "cambium_token" && evt.key !== "cambium_user") return;
    const nextToken = localStorage.getItem("cambium_token");
    const rawUser = localStorage.getItem("cambium_user");
    let nextUser: UserProfile | null = null;
    if (rawUser) {
      try {
        nextUser = JSON.parse(rawUser);
      } catch {
        nextUser = null;
      }
    }
    syncSessionCookie(nextToken, SESSION_WINDOW_SECONDS);
    useAuthStore.setState({
      token: nextToken,
      user: nextUser,
      isAuthenticated: Boolean(nextToken),
    });
  });
}
