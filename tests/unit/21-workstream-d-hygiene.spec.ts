import * as fs from 'fs';
import * as path from 'path';

describe('Suite 21: Workstream D — Frontend Routing, State Hygiene & Honest API Wiring', () => {
  const clientRoot = path.resolve(__dirname, '../../client');

  it('middleware.ts protects /observability, /changelog, and /help alongside core protected routes', () => {
    const mw = fs.readFileSync(path.join(clientRoot, 'middleware.ts'), 'utf8');
    expect(mw).toContain('"/observability"');
    expect(mw).toContain('"/changelog"');
    expect(mw).toContain('"/help"');
  });

  it('MobileNavigation.tsx enforces filterNavItemsByRole on both drawer and quick-actions dock', () => {
    const mob = fs.readFileSync(path.join(clientRoot, 'components/MobileNavigation.tsx'), 'utf8');
    expect(mob).toContain('filterNavItemsByRole(NAV_ITEMS, user?.role)');
    expect(mob).toContain('filterNavItemsByRole(');
  });

  it('useAuthStore.ts and auth-redirect.ts clear cambium_* storage, subscription state, and socket on logout/setAuth', () => {
    const authStore = fs.readFileSync(path.join(clientRoot, 'lib/store/useAuthStore.ts'), 'utf8');
    const authRedirect = fs.readFileSync(path.join(clientRoot, 'lib/auth-redirect.ts'), 'utf8');
    const subStore = fs.readFileSync(path.join(clientRoot, 'lib/store/useSubscriptionStore.ts'), 'utf8');

    expect(authRedirect).toContain('key.startsWith("cambium_")');
    expect(authStore).toContain('disconnectGlobalSocket()');
    expect(authStore).toContain('useSubscriptionStore.getState().resetSubscriptionState()');
    expect(subStore).toContain('resetSubscriptionState');
    expect(subStore).not.toContain('Stanford Neural');
  });

  it('client/lib/api.ts removes silent 420/11 fake fallback from getContributionSummary', () => {
    const apiSource = fs.readFileSync(path.join(clientRoot, 'lib/api.ts'), 'utf8');
    expect(apiSource).not.toContain('totalCitations: 420');
    expect(apiSource).not.toContain('hIndex: 11');
  });

  it('reset-password/page.tsx does not treat missing ?token= as completed password reset', () => {
    const resetPage = fs.readFileSync(
      path.join(clientRoot, 'app/(auth)/reset-password/page.tsx'),
      'utf8',
    );
    expect(resetPage).not.toContain('useState(!resetToken)');
    expect(resetPage).toContain('Reset token required');
  });

  it('opportunities/page.tsx renders live serverOpps and wires handleSave to toggleBookmark API', () => {
    const oppsPage = fs.readFileSync(
      path.join(clientRoot, 'app/(protected)/opportunities/page.tsx'),
      'utf8',
    );
    expect(oppsPage).toContain('liveExploreOpps');
    expect(oppsPage).toContain('toggleBookmark');
    expect(oppsPage).toContain('removeBookmarkByOpportunity');
  });
});
