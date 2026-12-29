import { create } from "zustand";
import { refreshAccessToken, resolveApiBase, resolveApiV1Base } from "@/lib/http-client";
import { clearFrontendQueryCache } from "@/lib/query-client";
import { disconnectGlobalSocket } from "@/lib/hooks/useSocket";
import { usePresenceStore } from "@/lib/store/usePresenceStore";
import { useSubscriptionStore } from "@/lib/store/useSubscriptionStore";
import {
  SESSION_EXPIRED_EVENT,
  SESSION_WINDOW_SECONDS,
  TOKEN_REFRESHED_EVENT,
  clearClientSessionStorage,
  clearOfflineIndexedDBs,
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
  city?: string;
  country?: string;
  position?: string;
  academicLevel?: string;
  researchLab?: string;
  startYear?: string;
  researchDescription?: string;
  researchGoals?: string[];
  skills?: string[];
  links?: Record<string, string>;
  avatarUrl?: string | null;
  photo?: string | null;
  orcid?: string;
  orcidId?: string | null;
  organizationId?: string | null;
  departmentId?: string | null;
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
  reconcileWithServer: () => Promise<UserProfile | null>;
  logout: () => Promise<void>;
}

function normalizeUserProfile(incoming: Partial<UserProfile>, existing?: UserProfile | null): UserProfile {
  const sameUser = existing && incoming.id && existing.id === incoming.id;
  const base = sameUser ? existing : ({} as Partial<UserProfile>);
  const merged: UserProfile = {
    ...(base as UserProfile),
    ...(incoming as UserProfile),
  };

  // Normalize photo / avatarUrl without wiping an existing photo on partial refresh payloads
  const incomingPhoto = incoming.photo !== undefined ? incoming.photo : incoming.avatarUrl;
  const resolvedPhoto =
    incomingPhoto !== undefined && incomingPhoto !== null && incomingPhoto !== ""
      ? incomingPhoto
      : sameUser
        ? existing?.photo || existing?.avatarUrl || null
        : null;

  merged.photo = resolvedPhoto;
  merged.avatarUrl = incoming.avatarUrl !== undefined ? incoming.avatarUrl : resolvedPhoto;

  // Normalize ORCID
  const resolvedOrcid = incoming.orcid || incoming.orcidId || (sameUser ? existing?.orcid || existing?.orcidId : undefined);
  if (resolvedOrcid) {
    merged.orcid = resolvedOrcid;
    merged.orcidId = resolvedOrcid;
  }

  const rawName = merged.fullName || merged.name || merged.username || "Scholar";
  merged.fullName = rawName;
  merged.name = merged.name || rawName;
  return merged;
}

function performFullClientTeardown(): void {
  clearClientSessionStorage();
  clearFrontendQueryCache();
  disconnectGlobalSocket();
  usePresenceStore.getState().resetAll();
  useSubscriptionStore.getState().resetSubscriptionState();
}

export const useAuthStore = create<AuthState>((set, get) => {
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
        ? normalizeUserProfile(user, null)
        : ({} as UserProfile);

      if (typeof window !== "undefined") {
        // Purge any prior account's cached state before storing the new session
        performFullClientTeardown();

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
        ? normalizeUserProfile(user, get().user)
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
        const updated: UserProfile = normalizeUserProfile({ ...state.user, ...patch }, state.user);
        if (typeof window !== "undefined") {
          localStorage.setItem("cambium_user", JSON.stringify(updated));
        }
        return { user: updated };
      });
    },
    reconcileWithServer: async () => {
      if (typeof window === "undefined") return null;
      const activeToken =
        get().token || localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
      if (!activeToken) return null;

      try {
        let activeAccess = activeToken;
        let res = await fetch(`${resolveApiV1Base()}/auth/me`, {
          method: "GET",
          credentials: "include",
          headers: { Authorization: `Bearer ${activeAccess}` },
          cache: "no-store",
        });
        if (res.status === 401) {
          const refreshed = await refreshAccessToken();
          if (!refreshed) return null;
          activeAccess = refreshed;
          res = await fetch(`${resolveApiV1Base()}/auth/me`, {
            method: "GET",
            credentials: "include",
            headers: { Authorization: `Bearer ${activeAccess}` },
            cache: "no-store",
          });
        }
        if (!res.ok) return null;
        const json = await res.json();
        const serverUser = json?.user;
        if (!serverUser?.id) return null;

        const prevId = get().user?.id;
        if (prevId && prevId !== serverUser.id) {
          performFullClientTeardown();
          localStorage.setItem("cambium_token", activeAccess);
          localStorage.setItem("cambium_access_token", activeAccess);
          localStorage.setItem("cambium_session_expiry", String(Date.now() + SESSION_WINDOW_SECONDS * 1000));
          syncSessionCookie(activeAccess, SESSION_WINDOW_SECONDS);
        }

        const merged = normalizeUserProfile(serverUser, prevId === serverUser.id ? get().user : null);
        localStorage.setItem("cambium_user", JSON.stringify(merged));
        set({ user: merged, token: activeAccess, isAuthenticated: true });
        return merged;
      } catch {
        return null;
      }
    },
    logout: async () => {
      if (typeof window !== "undefined") {
        const activeToken =
          localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
        // Await backend session revocation (blacklists JWT & clears HttpOnly refresh cookie)
        try {
          await fetch(`${resolveApiBase()}/auth/logout`, {
            method: "POST",
            credentials: "include",
            headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
            signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
              ? AbortSignal.timeout(3000)
              : undefined,
          });
        } catch {
          // Continue clearing local credentials even when offline
        }

        performFullClientTeardown();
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
        ? normalizeUserProfile(detail.user, state.user)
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
    performFullClientTeardown();
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
  });

  window.addEventListener("storage", (evt: StorageEvent) => {
    if (evt.key !== null && evt.key !== "cambium_token" && evt.key !== "cambium_user") return;
    const prevUserId = useAuthStore.getState().user?.id;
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

    const accountChanged =
      evt.key === null ||
      !nextToken ||
      (prevUserId && nextUser?.id && prevUserId !== nextUser.id) ||
      (prevUserId && !nextUser?.id);

    if (accountChanged) {
      clearFrontendQueryCache();
      disconnectGlobalSocket();
      usePresenceStore.getState().resetAll();
      useSubscriptionStore.getState().resetSubscriptionState(false);
      clearOfflineIndexedDBs();
    }

    syncSessionCookie(nextToken, SESSION_WINDOW_SECONDS);
    useAuthStore.setState({
      token: nextToken,
      user: nextUser,
      isAuthenticated: Boolean(nextToken),
    });
  });
}
