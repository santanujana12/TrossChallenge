import {
  componentNameFromRequestUrl,
  findComponentNames,
  parseFlightStream
} from '../linkedin/flight.js';

/**
 * Receives component responses from an authenticated browser session. The
 * browser adapter owns session secrets and never returns request headers here.
 */
export class LinkedInRscProvider {
  constructor({ browserSession }) {
    this.browserSession = browserSession;
  }

  async getProfile(linkedinProfileUrl) {
    const responses = await this.browserSession.captureProfileComponents(linkedinProfileUrl);
    const components = responses.map((response) => ({
      requestedComponent: componentNameFromRequestUrl(response.url),
      componentsInStream: findComponentNames(parseFlightStream(response.body))
    }));

    // The section mapper is introduced after its rules have been validated
    // against the captured AboveActivity, Experience, and BelowActivity data.
    return {
      sourceUrl: linkedinProfileUrl,
      fetchedAt: new Date().toISOString(),
      profile: emptyProfile(),
      meta: {
        provider: 'linkedin-rsc',
        partial: true,
        capturedComponentCount: components.length,
        components
      }
    };
  }
}

function emptyProfile() {
  return {
    firstName: null,
    lastName: null,
    fullName: null,
    publicIdentifier: null,
    headline: null,
    location: { country: null, region: null, city: null, displayName: null },
    about: null,
    profilePictureUrl: null,
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    languages: []
  };
}
