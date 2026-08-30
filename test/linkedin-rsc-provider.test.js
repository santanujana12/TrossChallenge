import assert from 'node:assert/strict';
import test from 'node:test';
import { createLinkedInRscProvider } from '../src/providers/linkedin-rsc-provider.js';

test('createLinkedInRscProvider resolves flight streams and returns structured profile', async () => {
  const topCardPayload = [
    '0:{"componentKey":"com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity","firstName":"Grace","lastName":"Hopper","headline":"Computer Scientist & US Navy Rear Admiral","summary":"Pioneered machine-independent programming languages.","locationName":"Arlington, Virginia, United States"}'
  ].join('\n');

  const expPayload = [
    '0:{"componentKey":"com.linkedin.sdui.generated.profile.dsl.impl.profileCardsExperienceOnly","elements":[{"title":"Director of Research","companyName":"Eckert-Mauchly Computer Corp","dateRange":"1949 - 1967 · 18 yrs","description":"Developed FLOW-MATIC compiler."}]}'
  ].join('\n');

  const mockBrowserSession = {
    async captureProfileComponents() {
      return {
        responses: [
          {
            url: 'https://www.linkedin.com/flagship-web/rsc-action/actions/component?componentId=com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity',
            body: topCardPayload
          },
          {
            url: 'https://www.linkedin.com/flagship-web/rsc-action/actions/component?componentId=com.linkedin.sdui.generated.profile.dsl.impl.profileCardsExperienceOnly',
            body: expPayload
          }
        ],
        pageData: null
      };
    }
  };

  const provider = createLinkedInRscProvider({ browserSession: mockBrowserSession });
  const result = await provider.getProfile('https://www.linkedin.com/in/grace-hopper/');

  assert.equal(result.sourceUrl, 'https://www.linkedin.com/in/grace-hopper/');
  assert.equal(result.profile.fullName, 'Grace Hopper');
  assert.equal(result.profile.firstName, 'Grace');
  assert.equal(result.profile.lastName, 'Hopper');
  assert.equal(result.profile.publicIdentifier, 'grace-hopper');
  assert.equal(result.profile.headline, 'Computer Scientist & US Navy Rear Admiral');
  assert.equal(result.profile.about, 'Pioneered machine-independent programming languages.');
  assert.equal(result.profile.location.country, 'United States');
  assert.equal(result.profile.experience.length, 1);
  assert.equal(result.profile.experience[0].title, 'Director of Research');
  assert.equal(result.profile.experience[0].companyName, 'Eckert-Mauchly Computer Corp');
  assert.equal(result.meta.provider, 'linkedin-rsc');
  assert.equal(result.meta.partial, false);
  assert.equal(result.meta.capturedComponentCount, 2);
  assert.equal(result.meta.stats.experienceCount, 1);
});
