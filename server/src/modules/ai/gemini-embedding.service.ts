import { Injectable, Logger, Optional } from '@nestjs/common';
import { createHash } from 'crypto';
import { AiModelRegistry } from './ai-model-registry';
import { AiObservabilityService } from '../analytics/ai-observability.service';
import { redactPiiForExternalLlm } from '../../common/security/pii-redactor.util';

export interface EmbeddingResult {
  embedding: number[];
  dimension: number;
  model: string;
  embeddingVersion: string;
  isMockFallback: boolean;
  embeddingMode?: 'live_provider' | 'deterministic_fallback';
}

export function isFallbackEmbeddingModel(model?: string | null): boolean {
  if (!model || !model.trim()) return true;
  const normalized = model.trim().toLowerCase();
  return (
    normalized.includes('fallback') ||
    normalized.startsWith('sha256') ||
    normalized === 'unavailable' ||
    normalized === 'none'
  );
}

export function isValidEmbeddingVector(
  vec: unknown,
  expectedDimension: number = 768,
): vec is number[] {
  if (!Array.isArray(vec) || vec.length !== expectedDimension) return false;
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = vec[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    normSq += v * v;
  }
  return normSq > 0;
}

@Injectable()
export class GeminiEmbeddingService {
  private readonly logger = new Logger(GeminiEmbeddingService.name);
  private readonly registry: AiModelRegistry;

  constructor(
    @Optional() registry?: AiModelRegistry,
    @Optional() private readonly aiObservability?: AiObservabilityService,
  ) {
    this.registry = registry || new AiModelRegistry();
  }

  private get defaultModel(): string {
    return this.registry.getSpec('embedding').modelId;
  }

  private get embeddingVersion(): string {
    return this.registry.getSpec('embedding').version;
  }

  private get targetDimension(): number {
    return this.registry.getSpec('embedding').embeddingDimensions || 768;
  }

  private getApiKey(): string | undefined {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key || key === 'your_google_gemini_api_key_here' || key.length <= 10) {
      return undefined;
    }
    return key;
  }

  /**
   * Generates a 768-dimensional normalized embedding for text using Google Gemini.
   * Enforces AbortController timeouts, daily cost cap (fail closed), telemetry, and
   * dimension validation, falling back cleanly to a deterministic L2-normalized vector
   * marked `isMockFallback: true` (callers MUST NOT persist or compare against live vectors).
   */
  async generateEmbedding(
    text: string,
    options?: { actorId?: string; callerScope?: 'system_ingestion' },
  ): Promise<EmbeddingResult> {
    const startMs = Date.now();
    const apiKey = this.getApiKey();
    const spec = this.registry.getSpec('embedding');
    const cleanText = text.trim();

    if (!cleanText) {
      return {
        embedding: new Array(this.targetDimension).fill(0),
        dimension: this.targetDimension,
        model: `${this.defaultModel}-deterministic-fallback`,
        embeddingVersion: this.embeddingVersion,
        isMockFallback: true,
        embeddingMode: 'deterministic_fallback',
      };
    }

    if (apiKey) {
      const rawCap = process.env.AI_DAILY_COST_CAP_USD;
      const dailyCap = rawCap !== undefined && rawCap !== '' ? Number(rawCap) : NaN;
      let capAllowsLiveCall = true;
      if (options?.callerScope !== 'system_ingestion' && Number.isFinite(dailyCap) && dailyCap > 0) {
        if (
          options?.actorId &&
          this.aiObservability &&
          typeof this.aiObservability.isDailyCostCapReached === 'function'
        ) {
          const capStatus = await this.aiObservability.isDailyCostCapReached(
            options.actorId,
            dailyCap,
          );
          if (capStatus.capped) {
            this.logger.warn(
              capStatus.checkFailed
                ? 'Unable to verify AI_DAILY_COST_CAP_USD for embedding call; failing closed to fallback.'
                : `AI_DAILY_COST_CAP_USD ($${dailyCap}) reached for embedding call; skipping external API.`,
            );
            capAllowsLiveCall = false;
          }
        } else {
          this.logger.warn(
            `AI_DAILY_COST_CAP_USD ($${dailyCap}) configured without actor/telemetry ledger for embedding; failing closed.`,
          );
          capAllowsLiveCall = false;
        }
      }

      if (capAllowsLiveCall) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), spec.timeoutMs);
        const boundedText = redactPiiForExternalLlm(cleanText).slice(0, spec.maxInputTokens * 4);
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.defaultModel}:embedContent`;
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            signal: controller.signal,
            body: JSON.stringify({
              model: `models/${this.defaultModel}`,
              content: {
                parts: [{ text: boundedText }],
              },
              outputDimensionality: this.targetDimension,
            }),
          });
          clearTimeout(timer);

          if (response.ok) {
            const data = await response.json();
            const values: unknown = data?.embedding?.values;
            if (isValidEmbeddingVector(values, this.targetDimension)) {
              await this.aiObservability
                ?.recordAiInteraction({
                  actorId: options?.actorId || null,
                  provider: 'google-gemini',
                  model: this.defaultModel,
                  requestType: 'embedding',
                  inputChars: boundedText.length,
                  outputChars: 0,
                  latencyMs: Date.now() - startMs,
                  outcome: 'SUCCESS',
                  isLiveProviderCall: true,
                })
                .catch(() => {});
              return {
                embedding: values,
                dimension: this.targetDimension,
                model: this.defaultModel,
                embeddingVersion: this.embeddingVersion,
                isMockFallback: false,
                embeddingMode: 'live_provider',
              };
            }
            const receivedLen = Array.isArray(values) ? values.length : 'non-array';
            this.logger.warn(
              `Embedding vector dimension mismatch (expected ${this.targetDimension}, got ${receivedLen}). Falling back cleanly.`,
            );
          } else {
            this.logger.warn(
              `Gemini Embedding API returned status ${response.status}. Using deterministic fallback.`,
            );
          }
        } catch (err: any) {
          clearTimeout(timer);
          this.logger.warn(
            `Gemini Embedding API connection error (${err?.name === 'AbortError' ? 'timeout' : 'network'}). Using deterministic fallback.`,
          );
        }

        await this.aiObservability
          ?.recordAiInteraction({
            actorId: options?.actorId || null,
            provider: 'google-gemini',
            model: this.defaultModel,
            requestType: 'embedding',
            inputChars: boundedText.length,
            outputChars: 0,
            latencyMs: Date.now() - startMs,
            outcome: 'FALLBACK',
            failureCategory: 'EMBEDDING_PROVIDER_FALLBACK',
            isLiveProviderCall: false,
          })
          .catch(() => {});
      }
    }

    // Deterministic mathematical fallback for offline/development mode
    // Callers MUST check `isMockFallback` and MUST NOT persist or compare against live vectors.
    return {
      embedding: this.generateDeterministicVector(cleanText, this.targetDimension),
      dimension: this.targetDimension,
      model: `${this.defaultModel}-deterministic-fallback`,
      embeddingVersion: this.embeddingVersion,
      isMockFallback: true,
      embeddingMode: 'deterministic_fallback',
    };
  }

  /**
   * Batch generation with rate-limiting support.
   */
  async generateBatchEmbeddings(
    texts: string[],
    concurrency = 5,
    options?: { actorId?: string },
  ): Promise<EmbeddingResult[]> {
    const results: EmbeddingResult[] = [];
    for (let i = 0; i < texts.length; i += concurrency) {
      const chunk = texts.slice(i, i + concurrency);
      const chunkResults = await Promise.all(
        chunk.map((t) => this.generateEmbedding(t, options)),
      );
      results.push(...chunkResults);
    }
    return results;
  }

  /**
   * Generates a unit-normalized (L2 norm = 1.0) 768-dimensional float vector
   * derived from the SHA-256 digest of the input string.
   */
  generateDeterministicVector(text: string, dimension: number = 768): number[] {
    const rawVector = new Float64Array(dimension);
    let hash = createHash('sha256').update(text).digest();

    for (let i = 0; i < dimension; i++) {
      if (i % 32 === 0 && i > 0) {
        hash = createHash('sha256').update(hash).digest();
      }
      const byteVal = hash[i % 32];
      // Map byte 0..255 to zero-centered range [-1.0, 1.0]
      rawVector[i] = (byteVal - 127.5) / 127.5;
    }

    // Compute Euclidean L2 Norm: ||v|| = sqrt(sum(v_i^2))
    let sumSq = 0;
    for (let i = 0; i < dimension; i++) {
      sumSq += rawVector[i] * rawVector[i];
    }
    const norm = Math.sqrt(sumSq) || 1;

    // Normalize to unit sphere for accurate cosine similarity
    const normalized: number[] = new Array(dimension);
    for (let i = 0; i < dimension; i++) {
      normalized[i] = parseFloat((rawVector[i] / norm).toFixed(6));
    }

    return normalized;
  }
}
