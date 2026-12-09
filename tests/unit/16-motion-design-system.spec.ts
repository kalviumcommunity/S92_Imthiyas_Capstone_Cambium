import * as fs from 'fs';
import * as path from 'path';
import {
  CAMBIUM_DURATION,
  CAMBIUM_EASING,
  CAMBIUM_SPRING,
  CAMBIUM_STAGGER,
  CAMBIUM_VIEWPORT,
} from '@/lib/motion/motion-tokens';
import {
  getReducedMotionTransition,
  INSTANT_TRANSITION,
  isReducedMotionPreferred,
} from '@/lib/motion/reduced-motion';
import {
  fadeUpVariants,
  listItemVariants,
  modalVariants,
  panelVariants,
  staggerContainerVariants,
  statusShakeVariants,
} from '@/lib/motion/variants';

function walkTsxFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsxFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Suite 16: Cambium Living Research Motion Design System', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

  it('defines W3C DTCG motion tokens in cambium.tokens.json matching runtime constants', () => {
    const tokens = JSON.parse(read('tokens/cambium.tokens.json'));
    expect(tokens.motion).toBeDefined();
    expect(tokens.motion.duration.instant.$value).toBe('90ms');
    expect(tokens.motion.duration.fast.$value).toBe('150ms');
    expect(tokens.motion.duration.normal.$value).toBe('260ms');
    expect(tokens.motion.duration.editorial.$value).toBe('520ms');
    expect(tokens.motion.duration.slow.$value).toBe('720ms');

    expect(tokens.motion.easing['living-ease-out'].$value).toEqual([...CAMBIUM_EASING.livingEaseOut]);
    expect(tokens.motion.easing['botanical-settle'].$value).toEqual([...CAMBIUM_EASING.botanicalSettle]);
    expect(tokens.motion.easing.exit.$value).toEqual([...CAMBIUM_EASING.exit]);

    expect(CAMBIUM_DURATION.instant).toBeCloseTo(0.09, 5);
    expect(CAMBIUM_DURATION.fast).toBeCloseTo(0.15, 5);
    expect(CAMBIUM_DURATION.normal).toBeCloseTo(0.26, 5);
    expect(CAMBIUM_SPRING.snappy.type).toBe('spring');
    expect(CAMBIUM_SPRING.tabIndicator.stiffness).toBe(380);
    expect(CAMBIUM_STAGGER.standard).toBe(0.06);
    expect(CAMBIUM_VIEWPORT.once).toBe(true);
  });

  it('provides strict LazyMotion + MotionConfig reducedMotion="user" in MotionProvider', () => {
    const src = read('client/components/motion/MotionProvider.tsx');
    expect(src).toContain('LazyMotion');
    expect(src).toContain('domAnimation');
    expect(src).toContain('strict');
    expect(src).toContain('MotionConfig');
    expect(src).toContain('reducedMotion="user"');
  });

  it('enforces tree-shaken `m` imports instead of full `motion` bundle across client sources', () => {
    const dirs = ['client/app', 'client/components', 'client/lib'];
    const files = dirs.flatMap((d) => walkTsxFiles(path.join(rootDir, d)));
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const importLines = content.match(/import\s+\{[^}]*\}\s+from\s+['"]framer-motion['"]/g) || [];
      for (const line of importLines) {
        const inner = line.match(/\{([^}]*)\}/)?.[1] ?? '';
        const specifiers = inner
          .split(',')
          .map((s) => s.trim().split(/\s+as\s+/)[0]?.trim())
          .filter(Boolean);
        if (specifiers.includes('motion')) {
          violations.push(`${path.relative(rootDir, file)}: ${line}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('replaces blocking animate-ping spatial transitions and enforces reduced-motion helpers', () => {
    const transitionSrc = read('client/components/ui/cambium-spatial-transition.tsx');
    expect(transitionSrc).not.toContain('animate-ping');
    expect(transitionSrc).toContain('pointer-events-none');

    const globalsCss = read('client/app/globals.css');
    expect(globalsCss).toContain('@media (prefers-reduced-motion: reduce)');
    expect(globalsCss).toContain('[data-hero-reveal]');

    const normal = { duration: 0.4, delay: 0.1 };
    expect(getReducedMotionTransition(normal, false)).toEqual(normal);
    expect(getReducedMotionTransition(normal, true)).toEqual({ duration: 0.01 });
    expect(INSTANT_TRANSITION.duration).toBe(CAMBIUM_DURATION.instant);
    expect(typeof isReducedMotionPreferred()).toBe('boolean');

    expect(fadeUpVariants.visible).toBeDefined();
    expect(panelVariants.visible).toBeDefined();
    expect(modalVariants.visible).toBeDefined();
    expect(listItemVariants.visible).toBeDefined();
    expect(statusShakeVariants.error).toBeDefined();
    expect(staggerContainerVariants(0.05).visible).toBeDefined();
  });
});
