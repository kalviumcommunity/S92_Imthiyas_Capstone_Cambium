import {
  SESSION_EXPIRED_EVENT,
  TOKEN_REFRESHED_EVENT,
  isAccessJwtExpired,
  sanitizeInternalRedirect,
} from '@/lib/auth-redirect';

function buildTestJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
}

describe('Suite 11: Auth Redirect Sanitization & Session Refresh Synchronization', () => {
  const originalFetch = global.fetch;
  const originalWindow = (globalThis as any).window;
  const originalDocument = (globalThis as any).document;
  const originalLocalStorage = (globalThis as any).localStorage;

  const storageMap = new Map<string, string>();
  const eventTarget = new EventTarget();
  let lastCookie = '';

  let apiFetch: typeof import('@/lib/http-client').apiFetch;
  let refreshAccessToken: typeof import('@/lib/http-client').refreshAccessToken;
  let useAuthStore: typeof import('@/lib/store/useAuthStore').useAuthStore;

  beforeAll(() => {
    const mockStorage: Storage = {
      get length() {
        return storageMap.size;
      },
      clear: () => storageMap.clear(),
      getItem: (key: string) => (storageMap.has(key) ? storageMap.get(key)! : null),
      key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
      removeItem: (key: string) => {
        storageMap.delete(key);
      },
      setItem: (key: string, value: string) => {
        storageMap.set(key, String(value));
      },
    };

    const mockWindow: any = {
      location: { hostname: 'localhost', protocol: 'http:' },
      addEventListener: eventTarget.addEventListener.bind(eventTarget),
      removeEventListener: eventTarget.removeEventListener.bind(eventTarget),
      dispatchEvent: eventTarget.dispatchEvent.bind(eventTarget),
    };

    const mockDocument: any = {
      get cookie() {
        return lastCookie;
      },
      set cookie(val: string) {
        lastCookie = val;
      },
    };

    (globalThis as any).localStorage = mockStorage;
    (globalThis as any).window = mockWindow;
    (globalThis as any).document = mockDocument;
    if (typeof (globalThis as any).CustomEvent !== 'function') {
      (globalThis as any).CustomEvent = class CustomEventShim extends Event {
        detail: any;
        constructor(type: string, init?: { detail?: any }) {
          super(type);
          this.detail = init?.detail;
        }
      };
    }

    const httpClient = require('@/lib/http-client');
    const authStoreModule = require('@/lib/store/useAuthStore');
    apiFetch = httpClient.apiFetch;
    refreshAccessToken = httpClient.refreshAccessToken;
    useAuthStore = authStoreModule.useAuthStore;
  });

  afterAll(() => {
    (globalThis as any).window = originalWindow;
    (globalThis as any).document = originalDocument;
    (globalThis as any).localStorage = originalLocalStorage;
  });

  beforeEach(() => {
    storageMap.clear();
    lastCookie = '';
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('sanitizes external and protocol-relative post-login redirect targets', () => {
    expect(sanitizeInternalRedirect('https://evil.example/phish')).toBe('/dashboard');
    expect(sanitizeInternalRedirect('//evil.example/phish')).toBe('/dashboard');
    expect(sanitizeInternalRedirect('/\\evil.example/phish')).toBe('/dashboard');
    expect(sanitizeInternalRedirect('javascript:alert(1)')).toBe('/dashboard');
    expect(sanitizeInternalRedirect('/workspace/123?tab=files')).toBe('/workspace/123?tab=files');
  });

  it('detects expired and wrong-type access JWTs while accepting valid unexpired access tokens', () => {
    const expiredJwt = buildTestJwt({
      id: 'user-1',
      type: 'access',
      exp: Math.floor(Date.now() / 1000) - 60,
    });
    const refreshJwt = buildTestJwt({
      id: 'user-1',
      type: 'refresh',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const validJwt = buildTestJwt({
      id: 'user-1',
      type: 'access',
      exp: Math.floor(Date.now() / 1000) + 900,
    });

    expect(isAccessJwtExpired(expiredJwt)).toBe(true);
    expect(isAccessJwtExpired(refreshJwt)).toBe(true);
    expect(isAccessJwtExpired(validJwt)).toBe(false);
    expect(isAccessJwtExpired('')).toBe(true);
  });

  it('synchronizes document.cookie and Zustand auth store when 401 triggers refresh rotation', async () => {
    const expiredJwt = buildTestJwt({
      id: 'scholar-1',
      type: 'access',
      exp: Math.floor(Date.now() / 1000) - 30,
    });
    const rotatedJwt = buildTestJwt({
      id: 'scholar-1',
      type: 'access',
      exp: Math.floor(Date.now() / 1000) + 900,
    });

    useAuthStore.getState().setAuth(
      {
        id: 'scholar-1',
        username: 'imthiyas',
        email: 'imthiyas@university.edu',
        fullName: 'Shaik Imthiyas',
      },
      expiredJwt,
    );

    const events: string[] = [];
    const onRefreshed = () => events.push(TOKEN_REFRESHED_EVENT);
    (globalThis as any).window.addEventListener(TOKEN_REFRESHED_EVENT, onRefreshed);

    const mockFetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ message: 'Token expired' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          token: rotatedJwt,
          user: {
            id: 'scholar-1',
            username: 'imthiyas',
            email: 'imthiyas@university.edu',
            fullName: 'Shaik Imthiyas',
            role: 'researcher',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: { status: 'ok' } }),
      });

    global.fetch = mockFetch as any;

    const res = await apiFetch('http://localhost:5000/api/v1/projects', { maxRetries: 0 });
    (globalThis as any).window.removeEventListener(TOKEN_REFRESHED_EVENT, onRefreshed);

    expect(res.status).toBe(200);
    expect(storageMap.get('cambium_token')).toBe(rotatedJwt);
    expect(lastCookie).toContain(`cambium_token=${rotatedJwt}`);
    expect(useAuthStore.getState().token).toBe(rotatedJwt);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(events).toContain(TOKEN_REFRESHED_EVENT);
  });

  it('clears stale client credentials when /auth/refresh rejects with 401', async () => {
    const expiredJwt = buildTestJwt({
      id: 'scholar-2',
      type: 'access',
      exp: Math.floor(Date.now() / 1000) - 30,
    });
    useAuthStore.getState().setAuth(
      {
        id: 'scholar-2',
        username: 'mentor2',
        email: 'mentor2@university.edu',
        fullName: 'Mentor Two',
      },
      expiredJwt,
    );

    const events: string[] = [];
    const onExpired = () => events.push(SESSION_EXPIRED_EVENT);
    (globalThis as any).window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Refresh token revoked' }),
    }) as any;

    const refreshed = await refreshAccessToken();
    (globalThis as any).window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);

    expect(refreshed).toBeNull();
    expect(storageMap.get('cambium_token')).toBeUndefined();
    expect(lastCookie).toContain('max-age=0');
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(events).toContain(SESSION_EXPIRED_EVENT);
  });

  it('normalizes abort/timeout errors cleanly and sanitizes Gmail/username login payloads', async () => {
    const { isAbortOrTimeoutError } = require('@/lib/http-client');
    const { loginUser, sanitizeUsernameFromEmail } = require('@/lib/api');

    expect(sanitizeUsernameFromEmail('shaik.imthiyas+lab@gmail.com')).toBe('shaik.imthiyas_lab');
    expect(sanitizeUsernameFromEmail('ai@mit.edu')).toBe('ai_scholar');
    expect(isAbortOrTimeoutError(new Error('signal is aborted without reason'))).toBe(true);

    // Abort / timeout error in apiFetch must surface a readable timeout message
    global.fetch = jest.fn().mockRejectedValue(new Error('signal is aborted without reason')) as any;
    await expect(
      apiFetch('http://localhost:5000/api/auth/google', {
        method: 'POST',
        maxRetries: 0,
        body: '{}',
      }),
    ).rejects.toThrow('Request timed out waiting for the Cambium server');

    // loginUser with plain username must NOT attach an invalid non-email `email` field
    const loginFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, token: 'jwt', user: { id: 'u-1' } }),
    });
    global.fetch = loginFetch as any;

    await loginUser({ usernameOrEmail: 'imthiyas', password: 'StrongPassword!1' });
    const sentBody = JSON.parse(loginFetch.mock.calls[0][1].body);
    expect(sentBody.username).toBe('imthiyas');
    expect(sentBody.email).toBeUndefined();
  });

  it('submits ORCID sign-in to backend JWT endpoint and maps production 403 on mock SAML cleanly', async () => {
    const { orcidAuthenticate, samlMockAuthenticate } = require('@/lib/api');
    const signedJwt = buildTestJwt({ id: 'orcid-user', type: 'access', exp: Math.floor(Date.now() / 1000) + 900 });

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        token: signedJwt,
        user: { id: 'orcid-user', fullName: 'Dr. Josiah Carberry', orcid: '0000-0002-1825-0097' },
      }),
    }) as any;

    const orcidRes = await orcidAuthenticate({
      orcid: '0000-0002-1825-0097',
      fullName: 'Dr. Josiah Carberry',
    });
    expect(orcidRes.token).toBe(signedJwt);

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ message: 'Mock SAML IdP endpoint is disabled in production.' }),
    }) as any;

    await expect(
      samlMockAuthenticate({ eppn: 'elena.vance@stanford.edu' }),
    ).rejects.toThrow(/disabled in production/i);
  });
});
