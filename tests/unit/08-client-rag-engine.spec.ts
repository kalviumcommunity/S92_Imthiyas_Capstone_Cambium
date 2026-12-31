import {
  queryRagEngine,
  RagResponse,
} from '../../client/lib/ai/rag-engine';

describe('Suite 08: Client-Side Local Reference Index (Honest Offline Fallback)', () => {
  it('should retrieve verified workflow guidance without fabricated grant IDs or fake page numbers', async () => {
    const res: RagResponse = await queryRagEngine({
      query: 'Horizon Europe NSF grant funding eligibility requirements',
      persona: 'General Assistant',
      topK: 2,
    });

    expect(res).toBeDefined();
    expect(res.mode).toBe('local_keyword_reference');
    expect(res.disclaimer).toBeDefined();
    expect(res.answer).toContain('Grant Discovery');
    expect(res.answer).not.toContain('NSF-BIO-26-891');
    expect(res.answer).not.toContain('Cell Systems 2025');
    expect(res.citations.length).toBeGreaterThan(0);
    expect(res.citations[0].isVerifiedDocument).toBe(false);
    expect(res.citations[0].page).toBeUndefined();
  });

  it('should switch into Methodology Auditor persona with qualitative integrity checklist', async () => {
    const res: RagResponse = await queryRagEngine({
      query: 'COPE double-blind peer review conflict of interest',
      persona: 'Methodology Auditor',
    });

    expect(res.persona).toBe('Methodology Auditor');
    expect(res.answer).toContain('Methodology Auditor');
    expect(res.answer).toContain('Internal Validity');
    expect(res.citations.some((c) => c.title.includes('COPE'))).toBe(true);
  });

  it('should switch into Statistical Rigor persona with real Vaswani reference and no fabricated proofs', async () => {
    const res: RagResponse = await queryRagEngine({
      query: 'Transformer attention scaled dot product formula',
      persona: 'Statistical Rigor',
    });

    expect(res.persona).toBe('Statistical Rigor');
    expect(res.answer).toContain('Statistical Rigor');
    expect(res.answer).toContain('Statistical Rigor Checklist');
    expect(res.answer).toContain('arXiv:1706.03762');
    expect(res.citations.some((c) => c.title.includes('Attention Is All You Need'))).toBe(true);
  });

  it('should switch into Reproducibility Engine persona with FAIR checklist', async () => {
    const res: RagResponse = await queryRagEngine({
      query: 'FAIR data management Zenodo and Dryad repositories',
      persona: 'Reproducibility Engine',
    });

    expect(res.persona).toBe('Reproducibility Engine');
    expect(res.answer).toContain('Reproducibility Engine');
    expect(res.answer).toContain('Computational Reproducibility Checklist');
    expect(res.citations.some((c) => c.title.includes('FAIR Data Management'))).toBe(true);
  });

  it('should provide honest fallback suggestions when query matches no local reference notes', async () => {
    const res: RagResponse = await queryRagEngine({
      query: 'xyzzy-random-unmatched-gibberish-string-12345',
    });

    expect(res.answer).toContain('Suggested Topics');
    expect(res.hasGroundedEvidence).toBe(false);
    expect(res.citations).toEqual([]);
  });

  it('should index short alphanumeric terms (R01, IRB) and clamp topK bounds safely', async () => {
    const res: RagResponse = await queryRagEngine({
      query: 'NIH R01 human subjects IRB',
      topK: 99,
    });

    expect(res.hasGroundedEvidence).toBe(true);
    expect(res.citations.length).toBeGreaterThan(0);
    expect(res.citations.length).toBeLessThanOrEqual(10);
    expect(res.citations.some((c) => c.title.includes('IRB') || c.title.includes('Grant'))).toBe(true);

    const blankRes = await queryRagEngine({ query: '   ' });
    expect(blankRes.hasGroundedEvidence).toBe(false);
    expect(blankRes.citations).toEqual([]);
  });
});
