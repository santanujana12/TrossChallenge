/**
 * Functional factory for the profile service boundary.
 */
export function createProfileService(provider) {
  async function fetchProfile(linkedinProfileUrl) {
    return provider.getProfile(linkedinProfileUrl);
  }

  return { fetchProfile };
}

// Backward-compatibility alias
export const ProfileService = createProfileService;
