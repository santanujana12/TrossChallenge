import 'dotenv/config';
import { buildApp } from './app.js';
import { readConfig } from './config.js';
import { ProfileService } from './profile-service.js';
import { MockProfileProvider } from './providers/mock-profile-provider.js';
import { LinkedInBrowserSession } from './linkedin/browser-session.js';
import { LinkedInRscProvider } from './providers/linkedin-rsc-provider.js';

const config = readConfig();
let provider;
if (config.profileProvider === 'mock') {
  provider = new MockProfileProvider();
} else if (config.profileProvider === 'linkedin-rsc') {
  provider = new LinkedInRscProvider({
    browserSession: new LinkedInBrowserSession(config.linkedin)
  });
} else {
  throw new Error(`Unsupported PROFILE_PROVIDER: ${config.profileProvider}`);
}

const app = buildApp({
  logger: true,
  config,
  profileService: new ProfileService(provider)
});

await app.listen({ host: config.host, port: config.port });
