import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Suite 38: AI Citation Provenance & No Fictional Scholarly Output', () => {
  it('removes fictional papers, fake DOIs, and invented citations from client/lib/ai/rag-engine.ts', () => {
    const src = read('client/lib/ai/rag-engine.ts');
    for (const forbidden of [
      'Imthiyas et al.',
      'Cell Systems 2025',
      'Rostova et al.',
      'Nature Materials 2026',
      'NSF-BIO-26-891',
      'ERC-2026-STG',
    ]) {
      expect(src).not.toContain(forbidden);
    }
    expect(src).toContain('local_keyword_reference');
    expect(src).toContain('arXiv:1706.03762');
  });

  it('removes fake initial chat, synthetic citation fallback, and fake DOI from agent-reader/page.tsx', () => {
    const src = read('client/app/(protected)/agent-reader/page.tsx');
    for (const forbidden of [
      'cell-systems-2025-0914',
      '10.1016/j.cambium.2026.01',
      'ZINC-250k',
      'ChEMBL-34',
      'Cell Systems, 2025; 18 pages',
      'page: i + 3',
    ]) {
      expect(src).not.toContain(forbidden);
    }
    expect(src).toContain('ungroundedNumericClaims');
    expect(src).toContain('uncertaintyNote');
  });

  it('removes fabricated offline fallback papers and Zenodo artifacts from client/lib/scholarly-api.ts', () => {
    const src = read('client/lib/scholarly-api.ts');
    for (const forbidden of [
      '10.1016/j.cels.2025.04.002',
      '10.1038/s42256-026-00812-4',
      '10.5281/zenodo.10492811',
      'zenodo-10828471',
      'Imthiyas, S.',
    ]) {
      expect(src).not.toContain(forbidden);
    }
    expect(src).toContain('const DEFAULT_SCHOLARLY_WORKS: ScholarlyWork[] = [];');
    expect(src).toContain('const DEFAULT_RESEARCH_ARTIFACTS: ResearchArtifact[] = [];');

    const cmdPalette = read('client/components/ui/command-palette.tsx');
    expect(cmdPalette).not.toContain('Rostova et al.');
    expect(cmdPalette).not.toContain('Nature Materials 2026');

    const reader = read('client/app/(protected)/agent-reader/page.tsx');
    expect(reader).not.toContain('L142-148');
    expect(reader).not.toContain('140,000 generated candidate molecules');
    expect(reader).not.toContain('14.2% down to 1.8%');

    const scholarApi = read('client/lib/scholarly-api.ts');
    expect(scholarApi).not.toContain('Dr. Elena Rodriguez');
    expect(scholarApi).not.toContain('Dr. Arjun Mehta');
    expect(scholarApi).not.toContain('+34% velocity');
  });

  it('enforces non-destructive embedding quarantine migration 026', () => {
    const mig = read('server/src/database/migrations/026_slice6_embedding_integrity.sql');
    expect(mig).toContain('embedding_space_status');
    expect(mig).toContain('quarantined_nonsemantic');
    expect(mig).not.toMatch(/DELETE\s+FROM\s+public\.(document_chunks|research_opportunities)/i);
  });
});
