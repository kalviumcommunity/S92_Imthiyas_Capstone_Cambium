"use client";

import React, { useEffect, useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { refreshAccessToken } from "@/lib/http-client";
import {
  clearClientSessionStorage,
  isAccessJwtExpired,
  sanitizeInternalRedirect,
  syncSessionCookie,
} from "@/lib/auth-redirect";
import { Lock } from "lucide-react";
import CambiumLogo from "@/components/CambiumLogo";
import { canAccessRoute, extractRoleFromJwt } from "@/lib/rbac";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const token = useAuthStore((state) => state.token);
  const userRole = useAuthStore((state) => state.user?.role);
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    const redirectToSignIn = () => {
      if (cancelled) return;
      setIsAuthorized(false);
      const rawPath = pathname + (searchParams?.toString() ? `?${searchParams.toString()}` : "");
      const safePath = sanitizeInternalRedirect(rawPath, "/dashboard");
      router.replace(`/sign-in?redirect=${encodeURIComponent(safePath)}&notice=auth_required`);
    };

    const validateSession = async () => {
      const storedToken =
        localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
      const expiry = localStorage.getItem("cambium_session_expiry");
      const isWindowExpired = expiry ? Date.now() > Number(expiry) : false;

      if (isWindowExpired) {
        clearClientSessionStorage();
        redirectToSignIn();
        return;
      }

      const activeToken = token || storedToken;
      if (!activeToken) {
        syncSessionCookie(null);
        redirectToSignIn();
        return;
      }

      if (isAccessJwtExpired(activeToken)) {
        const refreshed = await refreshAccessToken();
        if (cancelled) return;
        if (refreshed && !isAccessJwtExpired(refreshed)) {
          syncSessionCookie(refreshed);
          const refreshedRole = userRole || extractRoleFromJwt(refreshed);
          if (!canAccessRoute(refreshedRole, pathname || "/")) {
            setIsAuthorized(false);
            router.replace("/403");
            return;
          }
          setIsAuthorized(true);
          return;
        }
        clearClientSessionStorage();
        redirectToSignIn();
        return;
      }

      // Role & route permission verification before rendering protected shell
      const effectiveRole = userRole || extractRoleFromJwt(activeToken);
      if (!canAccessRoute(effectiveRole, pathname || "/")) {
        if (!cancelled) {
          setIsAuthorized(false);
          router.replace("/403");
        }
        return;
      }

      // Keep Edge middleware session cookie strictly aligned with active access token
      syncSessionCookie(activeToken);
      if (!cancelled) {
        setIsAuthorized(true);
      }
    };

    validateSession();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, token, userRole, pathname, searchParams, router]);

  if (!isAuthorized) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#FAF7F0] dark:bg-[#0E140F] text-[#202920] dark:text-[#EDEAE2] p-6 transition-colors duration-200">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <CambiumLogo size="lg" />
          <div className="flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-medium bg-[#DCE6D7] dark:bg-[#233527] text-[#3E6248] dark:text-[#4ADE80]">
            <Lock size={12} />
            <span>ENTERPRISE ACCESS GUARD</span>
          </div>
          <p className="text-xs sm:text-sm text-[#62685E] dark:text-[#9DA39A]">
            Verifying institutional credentials and session window...
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

