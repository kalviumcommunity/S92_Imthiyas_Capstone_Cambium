/**
 * Canonical Epistemic Tiers & Scoped Verification Definitions.
 * Aligned with docs/content/content-quality-standard.md (4-tier honesty model)
 * and migration 021_data_trust_provenance_and_verification.sql.
 *
 * Never collapse verification into one universal boolean; always scope assertions.
 */
export enum EpistemicTier {
  VERIFIED = 'VERIFIED',
  SOURCE_LINKED = 'SOURCE_LINKED',
  HUMAN_REVIEWED = 'HUMAN_REVIEWED',
  SELF_REPORTED = 'SELF_REPORTED',
  AI_GENERATED = 'AI_GENERATED',
  UNVERIFIED = 'UNVERIFIED',
}

export enum VerificationScope {
  IDENTIFIER_VALIDITY = 'IDENTIFIER_VALIDITY',
  SOURCE_EXISTENCE = 'SOURCE_EXISTENCE',
  SOURCE_ALLOWLIST_MATCH = 'SOURCE_ALLOWLIST_MATCH',
  METADATA_CONSISTENCY = 'METADATA_CONSISTENCY',
  DOCUMENT_CHECKSUM = 'DOCUMENT_CHECKSUM',
  AUTHOR_IDENTITY = 'AUTHOR_IDENTITY',
  HUMAN_REVIEW = 'HUMAN_REVIEW',
  AI_GENERATED_OUTPUT = 'AI_GENERATED_OUTPUT',
}

export enum VerificationOutcome {
  VERIFIED = 'VERIFIED',
  PARTIALLY_VERIFIED = 'PARTIALLY_VERIFIED',
  UNVERIFIED = 'UNVERIFIED',
  UNABLE_TO_VERIFY = 'UNABLE_TO_VERIFY',
  CONFLICTING = 'CONFLICTING',
  OUTDATED = 'OUTDATED',
  SOURCE_UNAVAILABLE = 'SOURCE_UNAVAILABLE',
}
