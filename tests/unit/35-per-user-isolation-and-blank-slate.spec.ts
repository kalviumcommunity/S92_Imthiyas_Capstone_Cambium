import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === 'dist') {
        continue;
      }
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Suite 35: Per-User Isolation, Blank-Slate Defaults & Creator Boundary Guards', () => {
  it('restricts /Profile.png strictly out of authenticated routes, GlobalSidebar, and Navbar', () => {
    const targets = [
      ...collectFiles(path.join(ROOT, 'client/app/(protected)'), ['.ts', '.tsx']),
      path.join(ROOT, 'client/components/GlobalSidebar.tsx'),
      path.join(ROOT, 'client/components/Navbar.tsx'),
    ];
    const violations: string[] = [];
    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      if (/\/Profile\.png/i.test(content)) {
        violations.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      }
    }
    expect(violations).toEqual([]);
  });

  it('eliminates creator IDs, DEFAULT_SCHOLAR_ID, MIT CSAIL, and AMET University leaks in authenticated views', () => {
    const targets = [
      ...collectFiles(path.join(ROOT, 'client/app/(protected)'), ['.ts', '.tsx']),
      path.join(ROOT, 'client/components/portfolio/EvidenceBasedContributions.tsx'),
    ];
    const forbidden = [
      /DEFAULT_SCHOLAR_ID/,
      /00000000-0000-0000-0000-000000000001/,
      /0000-0003-7492-1824/,
      /MIT CSAIL/,
      /AMET University/,
      /generate10kAuditEvents/,
      /CAMB-90214/,
    ];
    const violations: string[] = [];
    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      for (const re of forbidden) {
        if (re.test(content)) {
          violations.push(`${rel} matched ${re.source}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('fixes billing invoices contract bug and defaults useSubscriptionStore to clean free tier', () => {
    const billing = read('client/app/(protected)/billing/page.tsx');
    expect(billing).toContain('refreshFromServer');

    const subStoreSrc = read('client/lib/store/useSubscriptionStore.ts');
    expect(subStoreSrc).toContain('invJson?.invoices');
    expect(subStoreSrc).not.toContain('CAMB-90214');
    expect(subStoreSrc).not.toContain('invoices: [newInvoice, ...get().invoices]');

    const { useSubscriptionStore } = require('@/lib/store/useSubscriptionStore');
    const state = useSubscriptionStore.getState();
    expect(state.currentPlan).toBe('free');
    expect(state.tokensUsed).toBe(0);
    expect(state.paymentMethod).toBeNull();
    expect(state.invoices).toEqual([]);
  });

  it('enforces ProtectedShell remount boundary, scoped BroadcastChannel, namespaced sockets, and storage cleanup', () => {
    const protectedLayout = read('client/app/(protected)/layout.tsx');
    expect(protectedLayout).toContain('<ProtectedShell>');

    const protectedShell = read('client/components/auth/ProtectedShell.tsx');
    expect(protectedShell).toContain('key={userId || "anon"}');
    expect(protectedShell).toContain('reconcileWithServer');

    const authRedirect = read('client/lib/auth-redirect.ts');
    expect(authRedirect).toContain('key !== "cambium-theme"');
    expect(authRedirect).not.toContain('key !== "cambium_theme"');
    expect(authRedirect).toContain('cambium_offline_store');
    expect(authRedirect).toContain('CambiumOfflineDB');
    expect(authRedirect).toContain('cambium_dismiss_profile_prompt');

    const authStore = read('client/lib/store/useAuthStore.ts');
    expect(authStore).toContain('evt.key !== null');
    expect(authStore).toContain('usePresenceStore.getState().resetAll()');
    expect(authStore).toContain('await fetch(');
    expect(authStore).toContain('normalizeUserProfile');

    const useSocket = read('client/lib/hooks/useSocket.ts');
    expect(useSocket).toContain('socketsByNamespace');
    expect(useSocket).toContain('auth: (cb)');

    const collabDesk = read('client/components/workspace/CollaborativeProjectsDesk.tsx');
    expect(collabDesk).toContain('event.data?.userId === authUserId');
    expect(collabDesk).toContain('cambium_collaborative_projects_v2:${authUserId}');
  });

  it('enforces backend migration 022, cookie logout blacklisting, and zero creator defaults', () => {
    const migration = read('server/src/database/migrations/022_user_avatar_and_profile_fields.sql');
    for (const col of [
      'avatar_url',
      'headline',
      'bio',
      'city',
      'country',
      'position',
      'academic_level',
      'research_lab',
      'start_year',
      'graduation',
      'research_description',
      'research_goals',
      'skills',
      'links',
    ]) {
      expect(migration).toContain(col);
    }
    expect(migration).toContain('Rollback:');

    const authCtrl = read('server/src/modules/auth/auth.controller.ts');
    expect(authCtrl).toContain('req.cookies[ACCESS_COOKIE_NAME]');

    const contribCtrl = read('server/src/modules/contributions/contributions.controller.ts');
    expect(contribCtrl).not.toContain('DEFAULT_SCHOLAR_ID');
    expect(contribCtrl).not.toContain('00000000-0000-0000-0000-000000000001');

    const auditSvc = read('server/src/modules/audit/audit.service.ts');
    expect(auditSvc).not.toContain('FALLBACK_AUDIT_EVENTS');
    expect(auditSvc).not.toContain('Imthiyas');

    const instSvc = read('server/src/modules/institution/institution.service.ts');
    expect(instSvc).not.toContain('AMET University');

    const emailCtrl = read('server/src/modules/email/email.controller.ts');
    expect(emailCtrl).not.toContain('Imthiyas');

    const digestWorker = read('server/src/modules/email/workers/deadline-digest.worker.ts');
    expect(digestWorker).not.toContain('Imthiyas');

    const contribSvc = read('server/src/modules/contributions/contributions.service.ts');
    expect(contribSvc).not.toContain('seedInitialContributionsIfEmpty');
    expect(contribSvc).not.toContain('imthiyas');

    const authSvc = read('server/src/modules/auth/auth.service.ts');
    expect(authSvc).toContain('ghUser.avatar_url');
    expect(authSvc).toContain("typeof i === 'string' ? i : i?.name");
  });

  it('enforces blank-slate desks, dynamic socket auth callback, non-destructive cross-tab reset, and user-scoped keys', () => {
    const useSocket = read('client/lib/hooks/useSocket.ts');
    expect(useSocket).not.toContain('sock.auth = { token:');

    const subStore = read('client/lib/store/useSubscriptionStore.ts');
    expect(subStore).toContain('resetSubscriptionState: (removePersisted = false)');

    const authStore = read('client/lib/store/useAuthStore.ts');
    expect(authStore).toContain('useSubscriptionStore.getState().resetSubscriptionState(false)');
    expect(authStore).toContain('refreshAccessToken()');

    const osPage = read('client/app/(protected)/os/page.tsx');
    expect(osPage).not.toContain('useAuthStore.getState().user');
    expect(osPage).toContain('const SAVED_ITEMS: Array<');

    const communityPage = read('client/app/(protected)/community/page.tsx');
    expect(communityPage).toContain('const INITIAL_ACADEMIC_POSTS: AcademicPost[] = [];');
    expect(communityPage).not.toContain('"Dr. Arjun Rao": true');
    expect(communityPage).toContain('getUserScopedStorageKey("cambium_community_posts_v2"');

    const draftsDesk = read('client/components/workspace/ProposalDraftsDesk.tsx');
    expect(draftsDesk).toContain('const DEFAULT_COMMENTS: DraftComment[] = [];');
    expect(draftsDesk).toContain('const DEFAULT_DRAFTS: ProposalDraft[] = [];');
    expect(draftsDesk).toContain('getUserScopedStorageKey("cambium_workspace_drafts_v2"');

    const palette = read('client/components/ui/command-palette.tsx');
    expect(palette).toContain('const DEFAULT_RECENT_SEARCHES: string[] = [];');
    expect(palette).toContain('getUserScopedStorageKey("cambium_recent_searches"');

    const dataMgmt = read('client/app/(protected)/data-management/page.tsx');
    expect(dataMgmt).toContain('const REGISTERED_DATASETS: RegisteredDataset[] = [];');
    expect(dataMgmt).toContain('getUserScopedStorageKey("cambium_fair_datasets_v1"');

    for (const rel of [
      'client/app/(protected)/discover/page.tsx',
      'client/app/(protected)/opportunities/page.tsx',
      'client/app/bookmarks/page.tsx',
      'client/app/(protected)/grants/page.tsx',
      'client/app/(protected)/workspace/page.tsx',
      'client/app/(protected)/graph/page.tsx',
      'client/components/workspace/ProjectDigitalTwinOverview.tsx',
      'client/app/welcome/page.tsx',
    ]) {
      expect(read(rel)).toContain('getUserScopedStorageKey(');
    }

    const navbar = read('client/components/Navbar.tsx');
    expect(navbar).toContain('referrerPolicy="no-referrer"');
  });

  it('clears ProjectDigitalTwinOverview milestones, VirtualizedAuditLedger dead helper, and settings session placeholder', () => {
    const ledger = read('client/components/ui/VirtualizedAuditLedger.tsx');
    expect(ledger).not.toContain('generate10kAuditEvents');

    const twin = read('client/components/workspace/ProjectDigitalTwinOverview.tsx');
    expect(twin).toContain('const INITIAL_MILESTONES: ProjectMilestoneItem[] = [];');
    expect(twin).not.toContain('Train Foundation ViT Backbone');
    expect(twin).toContain('if (required.length === 0) return 0;');
    expect(twin).toContain('No milestones recorded yet');
    expect(twin).toContain('if (!Array.isArray(parsed)) return [];');
    expect(twin).toContain('loadedKeyRef.current !== milestonesKey');

    const settings = read('client/app/(protected)/settings/page.tsx');
    expect(settings).not.toContain('Current Browser Session');
    expect(settings).toContain('Loading active sessions…');
    expect(settings).toContain('No active sessions returned yet.');
    expect(settings).toContain('sessionsStatus === "error"');
    expect(settings).toContain('key={s.id || i}');
  });

  it('removes remaining static demo prefill from os/page.tsx and ProjectDigitalTwinOverview.tsx', () => {
    const osPage = read('client/app/(protected)/os/page.tsx');
    for (const leaked of [
      '0000-0002-1234-5678',
      'Chennai, India',
      '18-Day Active Streak',
      '7 saved papers',
      'MICCAI 2026',
      'Cellular Topology Lab Meeting',
      'Preprint Peer Review Session',
      'Foundation Models',
      'Medical Imaging',
      '?? 6',
    ]) {
      expect(osPage).not.toContain(leaked);
    }
    expect(osPage).toContain('const COLLECTIONS: Array<');
    expect(osPage).toContain('const WEEK_EVENTS: Array<');
    expect(osPage).toContain('const AGENDA_EVENTS: Array<');
    expect(osPage).toContain('No collections yet.');
    expect(osPage).toContain('No upcoming events or deadlines yet.');
    expect(osPage).toContain('Manage sessions');

    const twin = read('client/components/workspace/ProjectDigitalTwinOverview.tsx');
    for (const leaked of [
      'NSF #240891',
      'NSF Cyber-Physical Systems Award #240891',
      'brats-2024-t1t2-norm.h5',
      '$165.5k',
      'Multimodal Foundation Models for Low-Resource Clinical Imaging',
    ]) {
      expect(twin).not.toContain(leaked);
    }
    expect(twin).toContain('const INITIAL_DATASETS: DatasetVaultEntry[] = [];');
    expect(twin).toContain('No datasets linked yet');
    expect(twin).toContain('No linked grant');
  });
});
