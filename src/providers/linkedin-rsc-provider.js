import {
  componentNameFromRequestUrl,
  findComponentNames,
  parseFlightStream
} from '../linkedin/flight.js';
import { resolveFlightStream } from '../linkedin/flight-resolver.js';
import { mapLinkedInProfile } from '../linkedin/mapper.js';

/**
 * Functional factory for the LinkedIn RSC Provider.
 * Decodes React Flight streams from browser responses, resolves references, and maps structured data.
 */
export function createLinkedInRscProvider({ browserSession }) {
  async function getProfile(linkedinProfileUrl) {
    const captureResult = await browserSession.captureProfileComponents(linkedinProfileUrl);

    const responses = Array.isArray(captureResult) ? captureResult : (captureResult.responses || []);
    const pageData = captureResult.pageData || null;

    const components = [];
    const resolvedTrees = [];

    for (const response of responses) {
      const records = parseFlightStream(response.body);
      const requestedComponent = componentNameFromRequestUrl(response.url);
      const componentsInStream = findComponentNames(records);

      components.push({
        requestedComponent,
        componentsInStream
      });

      const resolvedRecords = resolveFlightStream(records);
      for (const record of resolvedRecords) {
        if (record.value && typeof record.value === 'object') {
          resolvedTrees.push(record.value);
        }
      }
    }

    const profile = mapLinkedInProfile({
      sourceUrl: linkedinProfileUrl,
      resolvedTrees,
      pageData
    });

    const isComplete = Boolean(
      profile.fullName &&
      (profile.experience.length > 0 || profile.education.length > 0 || profile.headline)
    );

    return {
      sourceUrl: linkedinProfileUrl,
      fetchedAt: new Date().toISOString(),
      profile,
      meta: {
        provider: 'linkedin-rsc',
        partial: !isComplete,
        capturedComponentCount: components.length,
        components,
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

  return { getProfile };
}

// Backward-compatibility alias
export const LinkedInRscProvider = createLinkedInRscProvider;
