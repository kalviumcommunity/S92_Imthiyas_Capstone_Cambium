import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Suite 29: AI Research Intelligence & Evaluation Guards', () => {
  it('enforces embedding-model segregation and exposes fallback metadata in DocumentRetrievalService', () => {
    const src = read('server/src/modules/ai/document-retrieval.service.ts');
    expect(src).toContain('chunk.embeddingModel = :embeddingModel');
    expect(src).toContain('embeddingModelUsed: queryEmbeddingModel');
    expect(src).toContain('usedFallbackEmbedding: isMockFallback');
  });

  it('golden-dataset.json covers ACL isolation, abstention, contradiction, prompt-injection, and citation scrubbing', () => {
    const raw = read('server/src/modules/ai/evaluation/golden-dataset.json');
    const items: Array<{ id: string; category: string }> = JSON.parse(raw);
    const categories = new Set(items.map((i) => i.category));
    expect(items.length).toBeGreaterThanOrEqual(18);
    for (const req of [
      'acl_isolation',
      'abstention',
      'grounded_synthesis',
      'prompt_injection_defense',
      'citation_verification',
    ]) {
      expect(categories.has(req)).toBe(true);
    }
  });

  it('retains canonical model/prompt registries and sanitized tool-error handling', () => {
    expect(fs.existsSync(path.join(ROOT, 'server/src/modules/ai/ai-model-registry.ts'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'server/src/modules/ai/ai-prompt-registry.ts'))).toBe(true);
    expect(read('server/src/modules/assistant/ai-tool-registry.ts')).toContain(
      "result: { error: 'Tool execution failed. Please try again.' }",
    );
  });
});
