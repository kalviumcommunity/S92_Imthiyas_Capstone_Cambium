import * as fs from 'fs';
import * as path from 'path';
import { fetchScholarlyWorks } from '@/lib/scholarly-api';
import {
  extractApiErrorMessage,
  formatCorrelationDiagnostic,
  isAbortOrTimeoutError,
} from '@/lib/http-client';

describe('Suite 13: Cross-Sprint Regression Guards (Days 02-11)', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('fetchScholarlyWorks normalizes OpenAlex results with inverted abstract reconstruction', async () => {
    const mockFetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        results: [
          {
            id: 'https://openalex.org/W12345',
            title: 'Equivariant Transformers in Quantum Chemistry',
            authorships: [{ author: { display_name: 'Dr. A. Patel' } }],
            publication_year: 2026,
            publication_date: '2026-03-14',
            cited_by_count: 42,
            doi: 'https://doi.org/10.1000/test',
            primary_location: { source: { display_name: 'Nature Computational Science' } },
            open_access: { oa_url: 'https://example.org/paper.pdf' },
            abstract_inverted_index: { Quantum: [0], symmetry: [1], holds: [2] },
            concepts: [{ display_name: 'Quantum ML' }],
          },
        ],
      }),
    });
    global.fetch = mockFetch as any;

    const works = await fetchScholarlyWorks({ query: 'quantum symmetry', limit: 2, sort: 'cited' });
    expect(works).toHaveLength(1);
    expect(works[0].title).toBe('Equivariant Transformers in Quantum Chemistry');
    expect(works[0].cited).toBe(42);
    expect(works[0].abstract).toBe('Quantum symmetry holds');
    expect(String(mockFetch.mock.calls[0][0])).toContain('sort=cited_by_count:desc');
  });

  it('isAbortOrTimeoutError, extractApiErrorMessage, and formatCorrelationDiagnostic work safely', () => {
    const timeoutErr = Object.assign(new Error('The operation was aborted due to timeout'), {
      name: 'TimeoutError',
    });
    expect(isAbortOrTimeoutError(timeoutErr)).toBe(true);
    expect(isAbortOrTimeoutError(new Error('Validation error'))).toBe(false);

    expect(extractApiErrorMessage({ message: ['Field required', 'Must be email'] }, 'Fallback')).toBe(
      'Field required · Must be email',
    );
    expect(extractApiErrorMessage({}, 'Fallback')).toBe('Fallback');
    expect(formatCorrelationDiagnostic({ incidentCode: 'SRE-NET-002', requestId: 'req-abc-123' })).toBe(
      'SRE-NET-002 · Ref: req-abc-123',
    );
  });

  it('preserves Day 10-11 accessibility & code-splitting architectural invariants in client source', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const globalsCss = fs.readFileSync(path.join(rootDir, 'client/app/globals.css'), 'utf8');
    const rootLayout = fs.readFileSync(path.join(rootDir, 'client/app/layout.tsx'), 'utf8');
    const authLayout = fs.readFileSync(path.join(rootDir, 'client/app/(auth)/layout.tsx'), 'utf8');
    const nextConfig = fs.readFileSync(path.join(rootDir, 'client/next.config.ts'), 'utf8');

    expect(globalsCss).toContain('.skip-to-main');
    expect(globalsCss).toContain('scroll-behavior: auto !important');
    expect(globalsCss).not.toContain('input.outline-none:focus-visible');
    expect(rootLayout).toContain('href="#main-content"');
    expect(authLayout).toContain('<main');
    expect(authLayout).toContain('id="main-content"');
    expect(nextConfig).toContain('optimizePackageImports');
  });
});
