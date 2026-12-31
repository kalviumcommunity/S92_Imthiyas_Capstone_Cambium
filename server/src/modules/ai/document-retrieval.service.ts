import { Injectable, Logger, Inject, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DocumentChunk } from './entities/document-chunk.entity';
import {
  GeminiEmbeddingService,
  isFallbackEmbeddingModel,
  isValidEmbeddingVector,
} from './gemini-embedding.service';
import { SharingService } from '../sharing/sharing.service';
import type { AuthenticatedUser } from '../auth/guards/jwt-auth.guard';

export interface AuthorizedRetrievalQuery {
  query: string;
  caller: Pick<AuthenticatedUser, 'id' | 'organizationId'>;
  memberWorkspaceIds?: string[];
  sharedDocumentIds?: string[];
  workspaceId?: string;
  documentId?: string;
  topK?: number;
  maxCosineDistance?: number;
  enforceEmbeddingModelMatch?: boolean;
}

export interface RetrievedChunkResult {
  chunk: DocumentChunk;
  rrfScore: number;
  cosineDistance?: number;
  semanticRank?: number;
  lexicalRank?: number;
}

@Injectable()
export class DocumentRetrievalService {
  private readonly logger = new Logger(DocumentRetrievalService.name);
  private readonly RRF_K = 60;

  constructor(
    @Optional()
    @InjectRepository(DocumentChunk)
    private readonly chunkRepo?: Repository<DocumentChunk>,
    @Optional()
    @Inject(GeminiEmbeddingService)
    private readonly embeddingService?: GeminiEmbeddingService,
    @Optional()
    @Inject(SharingService)
    private readonly sharingService?: SharingService,
  ) {}

  /**
   * Authorization-first Hybrid Retrieval across pgvector document chunks.
   * Caller ACL boundaries (PUBLIC | ownerId | memberWorkspaceIds | organizationId | active resource_shares)
   * are ALWAYS enforced BEFORE similarity ranking so unauthorized chunks can never enter LLM context.
   */
  async retrieveAuthorizedChunks(
    options: AuthorizedRetrievalQuery,
  ): Promise<{
    chunks: RetrievedChunkResult[];
    latencyMs: number;
    embeddingModelUsed?: string;
    embeddingVersionUsed?: string;
    usedFallbackEmbedding?: boolean;
    retrievalMode: 'hybrid' | 'lexical_only_fallback' | 'empty';
    semanticSkippedReason?: string;
  }> {
    const startMs = Date.now();
    if (!this.chunkRepo) {
      return { chunks: [], latencyMs: Date.now() - startMs, retrievalMode: 'empty' };
    }

    const topK = Math.min(Math.max(Number(options.topK) || 5, 1), 25);
    const cleanQuery = (options.query || '').trim();
    if (!cleanQuery) {
      return { chunks: [], latencyMs: Date.now() - startMs, retrievalMode: 'empty' };
    }

    let resolvedOptions: AuthorizedRetrievalQuery = options;
    if (options.sharedDocumentIds === undefined && this.sharingService && options.caller?.id) {
      try {
        const [sharedDocs, sharedArtifacts] = await Promise.all([
          this.sharingService.listSharedResourceIds(options.caller, 'workspace_document'),
          this.sharingService.listSharedResourceIds(options.caller, 'upload_artifact'),
        ]);
        const mergedSharedIds = Array.from(new Set([...sharedDocs, ...sharedArtifacts]));
        resolvedOptions = { ...options, sharedDocumentIds: mergedSharedIds };
      } catch (err: any) {
        this.logger.warn(`Failed to resolve active resource_shares for retrieval (failing closed): ${err?.message}`);
        resolvedOptions = { ...options, sharedDocumentIds: [] };
      }
    }

    const embService = this.embeddingService || new GeminiEmbeddingService();
    const embResult = await embService.generateEmbedding(cleanQuery, {
      actorId: options.caller?.id,
    });
    const {
      embedding,
      dimension: queryDimension,
      model: queryEmbeddingModel,
      embeddingVersion: queryEmbeddingVersion,
      isMockFallback,
    } = embResult;
    const expectedDim = typeof queryDimension === 'number' && queryDimension > 0 ? queryDimension : 768;
    const vectorValid =
      !isMockFallback &&
      !isFallbackEmbeddingModel(queryEmbeddingModel) &&
      isValidEmbeddingVector(embedding, expectedDim);

    let semantic: (DocumentChunk & { rawDistance?: string })[] = [];
    let semanticSkippedReason: string | undefined;

    if (vectorValid) {
      const vectorLiteral = `[${embedding.join(',')}]`;
      semantic = await this.fetchAuthorizedSemantic(
        vectorLiteral,
        topK * 2,
        resolvedOptions,
        queryEmbeddingModel,
        queryEmbeddingVersion,
      );
    } else {
      semanticSkippedReason = isMockFallback
        ? 'fallback_embedding_excluded_from_live_vector_space'
        : 'invalid_or_untrusted_embedding_vector';
    }

    const lexical = await this.fetchAuthorizedLexical(cleanQuery, topK * 2, resolvedOptions);

    const merged = new Map<string, RetrievedChunkResult>();
    const seenContentHashes = new Set<string>();

    semantic.forEach((entry, idx) => {
      const distance = entry.rawDistance !== undefined ? parseFloat(entry.rawDistance) : undefined;
      if (
        options.maxCosineDistance !== undefined &&
        distance !== undefined &&
        distance > options.maxCosineDistance
      ) {
        return;
      }
      if (seenContentHashes.has(entry.contentHash)) return;
      seenContentHashes.add(entry.contentHash);

      const rank = idx + 1;
      merged.set(entry.id, {
        chunk: entry,
        rrfScore: 1 / (this.RRF_K + rank),
        semanticRank: rank,
        cosineDistance: distance,
      });
    });

    lexical.forEach((chunk, idx) => {
      const rank = idx + 1;
      const lexScore = 1 / (this.RRF_K + rank);
      const existing = merged.get(chunk.id);
      if (existing) {
        existing.rrfScore += lexScore;
        existing.lexicalRank = rank;
      } else if (!seenContentHashes.has(chunk.contentHash)) {
        seenContentHashes.add(chunk.contentHash);
        merged.set(chunk.id, {
          chunk,
          rrfScore: lexScore,
          lexicalRank: rank,
        });
      }
    });

    const ranked = Array.from(merged.values())
      .sort((a, b) => b.rrfScore - a.rrfScore)
      .slice(0, topK);

    const retrievalMode: 'hybrid' | 'lexical_only_fallback' | 'empty' =
      ranked.length === 0
        ? 'empty'
        : vectorValid
          ? 'hybrid'
          : 'lexical_only_fallback';

    return {
      chunks: ranked,
      latencyMs: Date.now() - startMs,
      embeddingModelUsed: queryEmbeddingModel,
      embeddingVersionUsed: queryEmbeddingVersion,
      usedFallbackEmbedding: isMockFallback || !vectorValid,
      retrievalMode,
      ...(semanticSkippedReason ? { semanticSkippedReason } : {}),
    };
  }

  private applyAuthorizationScope(qb: any, options: AuthorizedRetrievalQuery): void {
    const clauses: string[] = [
      `chunk.visibility = 'PUBLIC'`,
      `chunk.ownerId = :callerId`,
    ];
    const params: Record<string, any> = {
      callerId: options.caller.id,
    };

    const wsIds = (options.memberWorkspaceIds || []).filter(Boolean);
    if (wsIds.length > 0) {
      clauses.push(`(chunk.visibility = 'WORKSPACE' AND chunk.workspaceId IN (:...wsIds))`);
      params.wsIds = wsIds;
    }

    if (options.caller.organizationId) {
      clauses.push(
        `(chunk.visibility = 'ORGANIZATION' AND chunk.organizationId = :orgId)`,
      );
      params.orgId = options.caller.organizationId;
    }

    const sharedDocIds = (options.sharedDocumentIds || []).filter(Boolean);
    if (sharedDocIds.length > 0) {
      clauses.push(`chunk.documentId IN (:...sharedDocIds)`);
      params.sharedDocIds = sharedDocIds;
    }

    qb.where(`(${clauses.join(' OR ')})`, params);

    if (options.workspaceId) {
      qb.andWhere('chunk.workspaceId = :filterWsId', { filterWsId: options.workspaceId });
    }
    if (options.documentId) {
      qb.andWhere('chunk.documentId = :filterDocId', { filterDocId: options.documentId });
    }
  }

  private async fetchAuthorizedSemantic(
    vectorLiteral: string,
    limit: number,
    options: AuthorizedRetrievalQuery,
    embeddingModel: string,
    embeddingVersion?: string,
  ): Promise<(DocumentChunk & { rawDistance?: string })[]> {
    try {
      const qb = this.chunkRepo!.createQueryBuilder('chunk');
      this.applyAuthorizationScope(qb, options);
      qb.andWhere('chunk.embedding IS NOT NULL');
      qb.andWhere('chunk.embeddingModel = :embeddingModel', { embeddingModel });
      qb.andWhere('chunk.embeddingSpaceStatus = :embSpaceStatus', {
        embSpaceStatus: 'active_verified_model',
      });
      if (embeddingVersion) {
        qb.andWhere('chunk.embeddingVersion = :embeddingVersion', { embeddingVersion });
      }
      qb.addSelect('chunk.embedding <=> :vectorLiteral::vector', 'rawDistance')
        .setParameter('vectorLiteral', vectorLiteral)
        .orderBy('rawDistance', 'ASC')
        .take(limit);

      const rawAndEntities = await qb.getRawAndEntities();
      return rawAndEntities.entities.map((entity, idx) =>
        Object.assign(entity, { rawDistance: rawAndEntities.raw[idx]?.rawDistance }),
      );
    } catch (err: any) {
      this.logger.warn(`Chunk vector retrieval degraded; engaging ACL-scoped in-memory cosine fallback: ${err?.message}`);
      return this.fallbackInMemorySemantic(vectorLiteral, limit, options, embeddingModel, embeddingVersion);
    }
  }

  private async fallbackInMemorySemantic(
    vectorLiteral: string,
    limit: number,
    options: AuthorizedRetrievalQuery,
    embeddingModel: string,
    embeddingVersion?: string,
  ): Promise<(DocumentChunk & { rawDistance?: string })[]> {
    try {
      const queryVec: number[] = JSON.parse(vectorLiteral);
      if (!isValidEmbeddingVector(queryVec, queryVec.length)) return [];
      const qb = this.chunkRepo!.createQueryBuilder('chunk');
      this.applyAuthorizationScope(qb, options);
      qb.andWhere('chunk.embedding IS NOT NULL');
      qb.andWhere('chunk.embeddingModel = :embeddingModel', { embeddingModel });
      qb.andWhere('chunk.embeddingSpaceStatus = :embSpaceStatus', {
        embSpaceStatus: 'active_verified_model',
      });
      if (embeddingVersion) {
        qb.andWhere('chunk.embeddingVersion = :embeddingVersion', { embeddingVersion });
      }
      qb.orderBy('chunk.createdAt', 'DESC')
        .take(Math.max(limit * 5, 100));

      const items = await qb.getMany();
      if (!items.length) return [];

      const scored: (DocumentChunk & { rawDistance?: string })[] = [];
      for (const chunk of items) {
        if (chunk.embeddingModel !== embeddingModel) continue;
        if (embeddingVersion && chunk.embeddingVersion !== embeddingVersion) continue;
        if (chunk.embeddingSpaceStatus !== 'active_verified_model') continue;

        let vec: number[] | null = null;
        if (typeof chunk.embedding === 'string') {
          try {
            vec = JSON.parse(chunk.embedding);
          } catch {
            vec = null;
          }
        } else if (Array.isArray(chunk.embedding)) {
          vec = chunk.embedding;
        }
        // Reject invalid, zero-norm, NaN/Infinity, or wrong-dimension stored vectors outright.
        if (!vec || !isValidEmbeddingVector(vec, queryVec.length)) continue;
        const distance = this.computeCosineDistance(queryVec, vec);
        scored.push(Object.assign(chunk, { rawDistance: distance.toFixed(6) }));
      }

      scored.sort((a, b) => parseFloat(a.rawDistance || '1') - parseFloat(b.rawDistance || '1'));
      return scored.slice(0, limit);
    } catch (fallbackErr: any) {
      this.logger.warn(`Chunk in-memory cosine fallback failed: ${fallbackErr?.message}`);
      return [];
    }
  }

  private computeCosineDistance(vecA: number[], vecB: number[]): number {
    if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
      return 1.0;
    }
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
      const a = vecA[i];
      const b = vecB[i];
      if (!Number.isFinite(a) || !Number.isFinite(b)) return 1.0;
      dot += a * b;
      normA += a * a;
      normB += b * b;
    }
    if (normA === 0 || normB === 0) return 1.0;
    return Math.max(0, 1 - dot / (Math.sqrt(normA) * Math.sqrt(normB)));
  }

  private async fetchAuthorizedLexical(
    query: string,
    limit: number,
    options: AuthorizedRetrievalQuery,
  ): Promise<DocumentChunk[]> {
    try {
      const qb = this.chunkRepo!.createQueryBuilder('chunk');
      this.applyAuthorizationScope(qb, options);
      qb.andWhere(
        `to_tsvector('english', coalesce(chunk.title, '') || ' ' || coalesce(chunk.sectionHeader, '') || ' ' || chunk.content) @@ plainto_tsquery('english', :q)`,
        { q: query },
      )
        .addSelect(
          `ts_rank(to_tsvector('english', coalesce(chunk.title, '') || ' ' || coalesce(chunk.sectionHeader, '') || ' ' || chunk.content), plainto_tsquery('english', :q))`,
          'lex_rank',
        )
        .orderBy('lex_rank', 'DESC')
        .addOrderBy('chunk.createdAt', 'DESC')
        .take(limit);
      return await qb.getMany();
    } catch (err: any) {
      this.logger.warn(`Chunk lexical retrieval degraded: ${err?.message}`);
      return [];
    }
  }
}
