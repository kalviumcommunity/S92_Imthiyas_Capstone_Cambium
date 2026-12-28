import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');

describe('Suite 32 — Developer Platform & Extensibility Guards', () => {
  test('every OpenAPI operation defines at least one tag and a non-empty summary', () => {
    const spec = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'docs/api/openapi.json'), 'utf8'),
    ) as {
      paths?: Record<string, Record<string, { tags?: string[]; summary?: string }>>;
    };
    const paths = Object.entries(spec.paths ?? {});
    expect(paths.length).toBeGreaterThan(300);

    const missingTags: string[] = [];
    const missingSummary: string[] = [];
    for (const [routePath, methods] of paths) {
      for (const [method, op] of Object.entries(methods)) {
        if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
        if (!op.tags || op.tags.length === 0) {
          missingTags.push(`${method.toUpperCase()} ${routePath}`);
        }
        if (!op.summary || op.summary.trim().length === 0) {
          missingSummary.push(`${method.toUpperCase()} ${routePath}`);
        }
      }
    }

    expect(missingTags).toEqual([]);
    expect(missingSummary).toEqual([]);
  });

  test('server/src/main.ts gates Swagger UI and its startup log on swaggerEnabled', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/src/main.ts'), 'utf8');
    expect(src).toContain('const swaggerEnabled =');
    expect(src).toContain('if (swaggerEnabled) {');
    expect(src).toContain('OpenAPI / Swagger documentation disabled in production');
  });

  test('export-openapi.ts stubs DataSource.initialize for offline contract generation', () => {
    const src = fs.readFileSync(
      path.join(ROOT, 'server/scripts/export-openapi.ts'),
      'utf8',
    );
    expect(src).toContain('DataSource.prototype.initialize = async function initializeStub()');
    expect(src).toContain("process.env.REDIS_URL = ''");
    expect(src).toContain('openapi.json');
  });
});
