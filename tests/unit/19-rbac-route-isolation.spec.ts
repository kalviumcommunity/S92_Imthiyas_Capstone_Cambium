import {
  canAccessRoute,
  extractRoleFromJwt,
  filterNavItemsByRole,
  normalizeClientRole,
} from '@/lib/rbac';

describe('Suite 19: Client RBAC Route Gating & Role-Scoped Navigation', () => {
  it('normalizes legacy uppercase and canonical CamelCase role strings identically', () => {
    expect(normalizeClientRole('RESEARCHER')).toBe('Researcher');
    expect(normalizeClientRole('Researcher')).toBe('Researcher');
    expect(normalizeClientRole('SUPER_ADMIN')).toBe('SuperAdmin');
    expect(normalizeClientRole('ComplianceOfficer')).toBe('ComplianceOfficer');
  });

  it('restricts privileged admin/governance routes from standard Researchers and allows Core Research', () => {
    expect(canAccessRoute('Researcher', '/dashboard')).toBe(true);
    expect(canAccessRoute('RESEARCHER', '/opportunities')).toBe(true);
    expect(canAccessRoute('Researcher', '/workspace')).toBe(true);
    expect(canAccessRoute('Researcher', '/audit')).toBe(false);
    expect(canAccessRoute('Researcher', '/observability')).toBe(false);
    expect(canAccessRoute('Researcher', '/compliance')).toBe(false);

    expect(canAccessRoute('ComplianceOfficer', '/audit')).toBe(true);
    expect(canAccessRoute('ComplianceOfficer', '/compliance')).toBe(true);
    expect(canAccessRoute('ComplianceOfficer', '/observability')).toBe(false);
    expect(canAccessRoute('SuperAdmin', '/observability')).toBe(true);
  });

  it('filters GlobalSidebar navigation items strictly by active user role', () => {
    const sampleNav = [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/workspace', label: 'Workspace' },
      { href: '/compliance', label: 'IRB Compliance' },
      { href: '/audit', label: 'Security & Audit' },
      { href: '/observability', label: 'Observability' },
    ];

    const scholarNav = filterNavItemsByRole(sampleNav, 'Researcher').map((n) => n.href);
    expect(scholarNav).toEqual(['/dashboard', '/workspace']);

    const adminNav = filterNavItemsByRole(sampleNav, 'SuperAdmin').map((n) => n.href);
    expect(adminNav).toEqual(['/dashboard', '/workspace', '/compliance', '/audit', '/observability']);
  });

  it('extracts role claims safely from unsigned JWT segments without crashing on malformed inputs', () => {
    const payload = Buffer.from(JSON.stringify({ role: 'PI' })).toString('base64url');
    expect(extractRoleFromJwt(`hdr.${payload}.sig`)).toBe('PI');
    expect(extractRoleFromJwt('invalid-token')).toBeNull();
  });
});
