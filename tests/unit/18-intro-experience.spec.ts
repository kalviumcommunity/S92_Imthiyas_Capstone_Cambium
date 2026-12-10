import * as fs from 'fs';
import * as path from 'path';

describe('Suite 18: Cambium Signature Intro Experience Invariants', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

  it('removes fake telemetry (Kernel 2.4, indexing strings, percentage bars) and procedural canvas loops', () => {
    const intro = read('client/components/landing/CambiumIntroPreloader.tsx');

    expect(intro).not.toContain('Kernel 2.4');
    expect(intro).not.toContain('INDEXING RESEARCH TOPICS');
    expect(intro).not.toContain('CONNECTING CITATION GRAPH');
    expect(intro).not.toContain('RESEARCH PLATFORM');
    expect(intro).not.toContain('<canvas');
    expect(intro).not.toContain('{progress}%');
  });

  it('uses tree-shaken Motion primitives cleanly without competing <h1> landmarks', () => {
    const intro = read('client/components/landing/CambiumIntroPreloader.tsx');

    expect(intro).toContain('from "framer-motion"');
    expect(intro).toContain('AnimatePresence');
    expect(intro).toContain('useReducedMotion');
    expect(intro).not.toContain('<motion.');
    expect(intro).not.toMatch(/<h1\s/);
    expect(intro).toContain('CAMBIUM RESEARCH · WORKSPACE');
    expect(intro).toContain('Skip [Esc]');
    expect(intro).toContain('INTRO_SEEN_STORAGE_KEY = "cambium-intro-seen"');
  });

  it('documents audit, design spec, motion system, and transition handoff', () => {
    const files = [
      'docs/design/cambium-intro-experience-audit.md',
      'docs/design/cambium-intro-experience-specification.md',
      'docs/design/cambium-motion-design-system.md',
      'docs/engineering/intro-to-landing-transition.md',
    ];
    for (const rel of files) {
      expect(fs.existsSync(path.join(rootDir, rel))).toBe(true);
    }
  });
});
