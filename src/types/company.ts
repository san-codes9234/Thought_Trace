/**
 * Curated company assessment profile types and evidence provenance contracts.
 */

export type CompanyTier =
  | 'tier_enterprise'
  | 'tier_growth'
  | 'tier_early_stage'
  | 'tier_baseline';

export type ProfileConfidence =
  | 'confirmed_public_baseline'
  | 'public_docs_verified'
  | 'community_curated'
  | 'general_fallback';

export type PreparationArchetype =
  | 'advanced_coding'
  | 'product_oriented_technical'
  | 'broad_graduate_technical'
  | 'enterprise_tech'
  | 'canonical_baseline';

export type KiitRecruitmentStatus =
  | 'verified_annual_campus'
  | 'verified_periodic_campus'
  | 'not_applicable';

export interface CompanyAssessmentProfile {
  id: string;
  displayName: string;
  tier: CompanyTier;
  confidence: ProfileConfidence;
  sourceCitation?: string | null;
  lastVerifiedAt?: string | null;
  assessmentFormat?: string | null;
  skillPriorityWeights: Record<string, number>;
  typicalDifficultyMix: Record<string, number>;
  limitationsDisclaimer: string;
  archetype?: PreparationArchetype | null;
  hiringTrackId?: string | null;
  kiitRecruitmentStatus?: KiitRecruitmentStatus | null;
  nonDsaGuidance?: string[] | null;
}

export interface CompanyProfileListResponse {
  items: CompanyAssessmentProfile[];
  total: number;
}
