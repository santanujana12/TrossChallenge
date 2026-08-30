import 'dotenv/config';
import { buildApp } from './app.js';
import { readConfig } from './config.js';
import { createProfileService } from './profile-service.js';
import { createMockProfileProvider } from './providers/mock-profile-provider.js';
import { createBrowserSession } from './linkedin/browser-session.js';
import { createLinkedInRscProvider } from './providers/linkedin-rsc-provider.js';

const config = readConfig();

let provider;
if (config.profileProvider === 'mock') {
  provider = createMockProfileProvider();
} else if (config.profileProvider === 'linkedin-rsc') {
  const browserSession = createBrowserSession(config.linkedin);
  provider = createLinkedInRscProvider({ browserSession });
} else {
  throw new Error(`Unsupported PROFILE_PROVIDER: ${config.profileProvider}`);
}

const profileService = createProfileService(provider);

const app = buildApp({
  logger: true,
  config,
  profileService
});

await app.listen({ host: config.host, port: config.port });
