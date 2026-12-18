import { Injectable } from '@nestjs/common';

export interface FeatureFlagContext {
  organizationId?: string | null;
  defaultEnabled?: boolean;
}

const KNOWN_PLATFORM_FLAGS = [
  'workspace_document_versioning',
  'community_moderation_queue',
  'automated_doi_deduplication',
  'ai_rag_reranking',
  'institutional_offboarding',
] as const;

@Injectable()
export class FeatureFlagService {
  /**
   * Evaluates a platform feature flag using environment variables:
   * - Global toggle: CAMBIUM_FLAG_<UPPER_FLAG>=true|false
   * - Per-tenant allowlist: CAMBIUM_FLAG_ORGS_<UPPER_FLAG>=uuid1,uuid2
   */
  isEnabled(flag: string, context?: FeatureFlagContext): boolean {
    const normalized = flag.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const orgAllowlistRaw = process.env[`CAMBIUM_FLAG_ORGS_${normalized}`];
    if (orgAllowlistRaw && context?.organizationId) {
      const allowedOrgs = orgAllowlistRaw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      if (allowedOrgs.includes(context.organizationId)) {
        return true;
      }
    }

    const raw = process.env[`CAMBIUM_FLAG_${normalized}`];
    if (raw === 'true' || raw === '1') return true;
    if (raw === 'false' || raw === '0') return false;
    return context?.defaultEnabled ?? true;
  }

  listFlags(organizationId?: string | null): Record<string, boolean> {
    const result: Record<string, boolean> = {};
    for (const flag of KNOWN_PLATFORM_FLAGS) {
      result[flag] = this.isEnabled(flag, { organizationId });
    }
    return result;
  }
}
