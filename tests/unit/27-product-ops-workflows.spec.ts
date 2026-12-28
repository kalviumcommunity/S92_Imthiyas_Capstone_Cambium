import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Suite 27: Product Operations — Workflows, Error Honesty & Authz Guards', () => {
  it('surfaces errors honestly on financial expense approve/reject actions in /grants', () => {
    const src = read('client/app/(protected)/grants/page.tsx');
    expect(src).not.toContain('approveExpenseRequest(ex.id).then(loadLiveFunding).catch(() => {})');
    expect(src).not.toContain('rejectExpenseRequest(ex.id, "Declined in review").then(loadLiveFunding).catch(() => {})');
    expect(src).toContain('Unable to approve expense request');
    expect(src).toContain('Unable to reject expense request');
  });

  it('surfaces evaluation-load failures on /peer-review and queue-refresh failures on /community', () => {
    const peer = read('client/app/(protected)/peer-review/page.tsx');
    const community = read('client/app/(protected)/community/page.tsx');
    expect(peer).toContain('Unable to load saved evaluation');
    expect(community).toContain('moderator queue could not be refreshed');
  });

  it('sanitizes AI tool execution errors instead of returning raw err.message', () => {
    const registry = read('server/src/modules/assistant/ai-tool-registry.ts');
    expect(registry).not.toContain("result: { error: err?.message || 'Tool execution failure' }");
    expect(registry).toContain("result: { error: 'Tool execution failed. Please try again.' }");
  });

  it('preserves controller-level JwtAuthGuard on projects and ownership checks on opportunities', () => {
    const projectsCtrl = read('server/src/modules/projects/projects.controller.ts');
    const oppsSvc = read('server/src/modules/opportunities/opportunities.service.ts');
    const samlCtrl = read('server/src/modules/auth/saml/saml.controller.ts');
    expect(projectsCtrl).toContain('@UseGuards(JwtAuthGuard)');
    expect((oppsSvc.match(/this\.assertOpportunityOwnerOrAdmin\(opp, caller\);/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(samlCtrl).toContain("Mock SAML IdP endpoint is disabled in production.");
  });
});
