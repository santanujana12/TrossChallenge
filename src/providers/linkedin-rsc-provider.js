import {
  componentNameFromRequestUrl,
  findComponentNames,
  parseFlightStream
} from '../linkedin/flight.js';
import { resolveFlightStream } from '../linkedin/flight-resolver.js';
import { emptyProfile, mapLinkedInProfile } from '../linkedin/mapper.js';

/**
 * Receives component responses and page data from an authenticated browser session.
 * Decodes React Flight streams, resolves references, and maps structured profile data.
 */
export class LinkedInRscProvider {
  constructor({ browserSession }) {
    this.browserSession = browserSession;
  }

  async getProfile(linkedinProfileUrl) {
    const captureResult = await this.browserSession.captureProfileComponents(linkedinProfileUrl);

    // Support both array return and { responses, pageData } object return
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
}
