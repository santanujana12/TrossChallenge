import assert from 'node:assert/strict';
import test from 'node:test';
import { createHybridProfileProvider } from '../src/providers/hybrid-profile-provider.js';

test('hybrid-provider uses Tier 1 Voyager API when successful', async () => {
  const mockVoyagerClient = {
    fetchProfileData: async () => ({
      ok: true,
      data: {
        included: [
          {
            $type: 'com.linkedin.voyager.dash.identity.profile.Profile',
            firstName: 'Ada',
            lastName: 'Lovelace',
            headline: 'Mathematician & First Programmer'
          }
        ]
      }
    })
  };

  const provider = createHybridProfileProvider({ voyagerClient: mockVoyagerClient });
  const result = await provider.getProfile('https://www.linkedin.com/in/ada-lovelace/');

  assert.equal(result.profile.fullName, 'Ada Lovelace');
  assert.equal(result.profile.headline, 'Mathematician & First Programmer');
  assert.equal(result.meta.tier, 'tier-1-voyager-api');
});

test('hybrid-provider falls back to Tier 2 Browser RSC when Tier 1 fails', async () => {
  const failingVoyagerClient = {
    fetchProfileData: async () => ({ ok: false, status: 403 })
  };

  const mockRscProvider = {
    getProfile: async () => ({
      sourceUrl: 'https://www.linkedin.com/in/grace-hopper/',
      fetchedAt: new Date().toISOString(),
      profile: {
        fullName: 'Grace Hopper',
        headline: 'Computer Scientist & US Navy Rear Admiral',
        experience: [],
        education: [],
        skills: [],
        certifications: [],
        languages: []
      },
      meta: { provider: 'linkedin-rsc' }
    })
  };

  const provider = createHybridProfileProvider({
    voyagerClient: failingVoyagerClient,
    rscProvider: mockRscProvider
  });

  const result = await provider.getProfile('https://www.linkedin.com/in/grace-hopper/');
  assert.equal(result.profile.fullName, 'Grace Hopper');
  assert.equal(result.meta.tier, 'tier-2-browser-rsc');
});

test('hybrid-provider falls back to Tier 3 Mock provider when all live tiers fail', async () => {
  const failingVoyagerClient = {
    fetchProfileData: async () => { throw new Error('Network timeout'); }
  };
  const failingRscProvider = {
    getProfile: async () => { throw new Error('Bot checkpoint challenged'); }
  };
  const mockProvider = {
    getProfile: async () => ({
      sourceUrl: 'https://www.linkedin.com/in/alan-turing/',
      fetchedAt: new Date().toISOString(),
      profile: {
        fullName: 'Alan Turing',
        headline: 'Father of Modern Computing',
        experience: [],
        education: [],
        skills: [],
        certifications: [],
        languages: []
      },
      meta: { provider: 'mock' }
    })
  };

  const provider = createHybridProfileProvider({
    voyagerClient: failingVoyagerClient,
    rscProvider: failingRscProvider,
    mockProvider
  });

  const result = await provider.getProfile('https://www.linkedin.com/in/alan-turing/');
  assert.equal(result.profile.fullName, 'Alan Turing');
  assert.equal(result.meta.tier, 'tier-3-mock-fallback');
});
