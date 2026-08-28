export class ProfileService {
  constructor(provider) {
    this.provider = provider;
  }

  async fetchProfile(linkedinProfileUrl) {
    return this.provider.getProfile(linkedinProfileUrl);
  }
}
