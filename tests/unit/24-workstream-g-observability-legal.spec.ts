import * as fs from 'fs';
import * as path from 'path';

describe('Suite 24: Workstream G — Unified AI Telemetry, Env Hygiene, Legal & Docs Sync', () => {
  const root = path.resolve(__dirname, '../..');

  it('wires AssistantService telemetry to AiObservabilityService (ai_telemetry_events)', () => {
    const assistant = fs.readFileSync(
      path.join(root, 'server/src/modules/assistant/assistant.service.ts'),
      'utf8',
    );
    expect(assistant).toContain('AiObservabilityService');
    expect(assistant).toContain('recordAiInteraction');
  });

  it('consumes OPENALEX_POLITE_EMAIL and FRONTEND_URL dynamically', () => {
    const crawler = fs.readFileSync(
      path.join(root, 'server/src/modules/ingestion/crawlers/openalex.crawler.ts'),
      'utf8',
    );
    const scholarly = fs.readFileSync(path.join(root, 'client/lib/scholarly-api.ts'), 'utf8');
    const emailSvc = fs.readFileSync(
      path.join(root, 'server/src/modules/email/email.service.ts'),
      'utf8',
    );
    expect(crawler).toContain('OPENALEX_POLITE_EMAIL');
    expect(scholarly).toContain('NEXT_PUBLIC_OPENALEX_POLITE_EMAIL');
    expect(emailSvc).toContain('FRONTEND_URL');
    expect(emailSvc).not.toContain('"http://localhost:3000/opportunities"');
  });

  it('removes legal placeholder dates/entities and conflicting MIT Cambridge address', () => {
    const viewer = fs.readFileSync(path.join(root, 'client/components/legal/LegalViewer.tsx'), 'utf8');
    const privacy = fs.readFileSync(path.join(root, 'client/components/legal/PrivacyContent.tsx'), 'utf8');
    const terms = fs.readFileSync(path.join(root, 'client/components/legal/TermsContent.tsx'), 'utf8');

    expect(viewer).not.toContain('DD Month YYYY');
    expect(privacy).not.toContain('OPERATOR_LEGAL_ENTITY_NAME');
    expect(terms).not.toContain('77 Massachusetts Avenue');
    expect(terms).not.toContain('legal@cambium.mit.edu');
  });

  it('synchronizes AGENTS.md, README.md, docker-compose.yml, and nginx config to Next.js 16.4.6 / NestJS 12.0.1', () => {
    for (const rel of ['AGENTS.md', 'README.md', 'docker-compose.yml', 'nginx/conf.d/cambium.conf']) {
      const content = fs.readFileSync(path.join(root, rel), 'utf8');
      expect(content).not.toContain('Next.js 15');
      expect(content).not.toContain('NestJS 10');
      expect(content).toContain('Next.js 16.4.6');
      expect(content).toContain('NestJS 12.0.1');
    }
  });
});
