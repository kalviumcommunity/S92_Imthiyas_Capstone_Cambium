import fs from 'fs';
import path from 'path';
import { generateBibtex } from '../../client/lib/citation';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Suite 28: Data Lifecycle, Provenance & Trust Guards', () => {
  it('generateBibtex escapes LaTeX special characters in title, venue, and authors', () => {
    const bib = generateBibtex({
      title: 'Cost & Risk: 100% $50_k #1',
      venue: 'Journal of R&D_Systems',
      authors: ['Alice O_Neil & Bob'],
      year: 2026,
      entryType: 'article',
    });
    expect(bib).toContain('title = {Cost \\& Risk: 100\\% \\$50\\_k \\#1}');
    expect(bib).toContain('journal = {Journal of R\\&D\\_Systems}');
    expect(bib).toContain('author = {Alice O\\_Neil \\& Bob}');
  });

  it('citation-verifier exposes scoped SOURCE_LINKED tier and states claimSupportChecked: false', () => {
    const src = read('server/src/modules/assistant/citation-verifier.service.ts');
    expect(src).toContain("epistemicTier: 'SOURCE_LINKED'");
    expect(src).toContain("verificationScope: 'SOURCE_ALLOWLIST_MATCH'");
    expect(src).toContain('claimSupportChecked: false');
  });

  it('epistemic-tier.ts defines canonical 4-tier trust enums matching migration 021', () => {
    const ts = read('server/src/common/trust/epistemic-tier.ts');
    const sql = read('server/src/database/migrations/021_data_trust_provenance_and_verification.sql');
    for (const tier of ['VERIFIED', 'SOURCE_LINKED', 'HUMAN_REVIEWED', 'SELF_REPORTED', 'AI_GENERATED', 'UNVERIFIED']) {
      expect(ts).toContain(tier);
      expect(sql).toContain(`'${tier}'`);
    }
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.provenance_verification_records');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql).toContain('Rollback: DROP TABLE IF EXISTS public.provenance_verification_records;');
  });
});
