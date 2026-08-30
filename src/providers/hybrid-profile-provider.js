import { mapVoyagerProfile } from '../linkedin/voyager-mapper.js';

/**
 * Functional factory for the Hybrid Multi-Tiered Profile Provider.
 * Tier 1: Direct Voyager REST/GraphQL API (Instant ~300ms fetch, 0 browser overhead)
 * Tier 2: React Flight SDUI Browser Session (Component interception + DOM / JSON-LD)
 * Tier 3: Deterministic fallback provider
 */
export function createHybridProfileProvider({ voyagerClient, rscProvider, mockProvider, logger = false } = {}) {
  async function getProfile(linkedinProfileUrl) {
    const attemptedTiers = [];

    // --- Tier 1: Direct Voyager REST/GraphQL API ---
    if (voyagerClient) {
      try {
        attemptedTiers.push('voyager-api');
        const result = await voyagerClient.fetchProfileData(linkedinProfileUrl);
        if (result && result.ok && result.data) {
          const profile = mapVoyagerProfile({
            sourceUrl: linkedinProfileUrl,
            voyagerData: result.data
          });

          if (profile.fullName || profile.firstName) {
            return {
              sourceUrl: linkedinProfileUrl,
              fetchedAt: new Date().toISOString(),
              profile,
              meta: {
                provider: 'linkedin-voyager',
                tier: 'tier-1-voyager-api',
                partial: !(profile.experience.length > 0 || profile.education.length > 0 || profile.headline),
                stats: {
                  experienceCount: profile.experience.length,
                  educationCount: profile.education.length,
                  skillsCount: profile.skills.length,
                  certificationsCount: profile.certifications.length,
                  languagesCount: profile.languages.length
                }
              }
            };
          }
        }
      } catch (err) {
        if (logger) console.warn('[HybridProvider] Tier 1 (Voyager API) failed, falling back:', err.message);
      }
    }

    // --- Tier 2: Browser RSC Session (Flight streams + DOM / JSON-LD) ---
    if (rscProvider) {
      try {
        attemptedTiers.push('browser-rsc');
        const rscResult = await rscProvider.getProfile(linkedinProfileUrl);
        if (rscResult && rscResult.profile && (rscResult.profile.fullName || rscResult.profile.headline)) {
          return {
            ...rscResult,
            meta: {
              ...rscResult.meta,
              tier: 'tier-2-browser-rsc',
              attemptedTiers
            }
          };
        }
      } catch (err) {
        if (logger) console.warn('[HybridProvider] Tier 2 (Browser RSC) failed, falling back:', err.message);
      }
    }

    // --- Tier 3: Mock Fallback (if enabled or testing) ---
    if (mockProvider) {
      attemptedTiers.push('mock-fallback');
      const mockResult = await mockProvider.getProfile(linkedinProfileUrl);
      return {
        ...mockResult,
        meta: {
          ...mockResult.meta,
          tier: 'tier-3-mock-fallback',
          attemptedTiers
        }
      };
    }

    throw new Error(`Profile retrieval failed across all configured tiers: [${attemptedTiers.join(', ')}]`);
  }

  return { getProfile };
}
