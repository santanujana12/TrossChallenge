/**
 * Functional factory for local mock profile data.
 */
export function createMockProfileProvider() {
  async function getProfile(linkedinProfileUrl) {
    const slug = new URL(linkedinProfileUrl).pathname.split('/').filter(Boolean).at(-1);

    return {
      sourceUrl: linkedinProfileUrl,
      fetchedAt: new Date().toISOString(),
      profile: {
        firstName: 'Example',
        lastName: 'Candidate',
        fullName: 'Example Candidate',
        publicIdentifier: slug,
        headline: 'Software Engineer',
        location: { country: null, region: null, city: null, displayName: null },
        about: null,
        profilePictureUrl: null,
        experience: [],
        education: [],
        skills: [],
        certifications: [],
        languages: []
      },
      meta: { provider: 'mock', partial: true }
    };
  }

  return { getProfile };
}

// Backward-compatibility alias
export const MockProfileProvider = createMockProfileProvider;
