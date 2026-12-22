import type { Page } from "@playwright/test";

export const E2E_USER = {
  username: "e2e_scholar_2026",
  fullName: "Dr. E2E Scholar",
  email: "e2e.scholar@cambium.research",
  password: "CambiumE2E!2026",
  institution: "Cambium Research Institute",
};

interface CachedSession {
  token: string;
  user: Record<string, any>;
  mode: "live_api" | "ci_client_only";
}

let cachedSession: CachedSession | null = null;

function createCiFallbackJwt(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      id: "e2e00000-0000-4000-8000-000000000001",
      email: E2E_USER.email,
      username: E2E_USER.username,
      role: "RESEARCHER",
      type: "access",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url");
  return `${header}.${payload}.ci_e2e_signature`;
}

export async function getOrProvisionE2eSession(): Promise<CachedSession> {
  if (cachedSession) return cachedSession;

  const apiBase = (process.env.E2E_API_URL || "http://127.0.0.1:5000/api/v1").replace(/\/$/, "");

  try {
    let res = await fetch(`${apiBase}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: E2E_USER.email, password: E2E_USER.password }),
    });

    if (!res.ok) {
      res = await fetch(`${apiBase}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(E2E_USER),
      });
    }

    if (res.ok) {
      const data = await res.json();
      if (data?.token && data?.user) {
        cachedSession = { token: data.token, user: data.user, mode: "live_api" };
        return cachedSession;
      }
    }
  } catch {
    // Reached when backend is absent
  }

  if (
    process.env.E2E_STRICT_API === "1" ||
    process.env.E2E_STRICT_API === "true" ||
    process.env.E2E_ALLOW_MOCK_AUTH !== "1"
  ) {
    throw new Error(
      `Backend auth provisioning failed against ${apiBase}. Refusing to forge ci_client_only JWT (set E2E_ALLOW_MOCK_AUTH=1 only for offline client-only smoke fixtures).`,
    );
  }

  cachedSession = {
    token: createCiFallbackJwt(),
    user: {
      id: "e2e00000-0000-4000-8000-000000000001",
      email: E2E_USER.email,
      username: E2E_USER.username,
      fullName: E2E_USER.fullName,
      role: "RESEARCHER",
      institution: E2E_USER.institution,
      onboardingCompleted: true,
    },
    mode: "ci_client_only",
  };
  return cachedSession;
}

export async function authenticateE2eSession(page: Page): Promise<CachedSession> {
  const session = await getOrProvisionE2eSession();
  const baseUrl = process.env.BASE_URL || "http://localhost:3000";

  await page.context().addCookies([
    {
      name: "cambium_token",
      value: session.token,
      url: baseUrl,
      sameSite: "Lax",
    },
  ]);

  await page.addInitScript(
    ({ token, user }) => {
      const expiry = Date.now() + 30 * 24 * 60 * 60 * 1000;
      localStorage.setItem("cambium_token", token);
      localStorage.setItem("cambium_access_token", token);
      localStorage.setItem("cambium_user", JSON.stringify(user));
      localStorage.setItem("cambium_session_expiry", String(expiry));
      document.cookie = `cambium_token=${token}; path=/; max-age=${30 * 24 * 60 * 60}; SameSite=Lax`;
    },
    { token: session.token, user: session.user },
  );

  return session;
}
