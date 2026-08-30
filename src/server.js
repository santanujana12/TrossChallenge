import 'dotenv/config';
import { buildApp } from './app.js';
import { readConfig } from './config.js';
import { createProfileService } from './profile-service.js';
import { createMockProfileProvider } from './providers/mock-profile-provider.js';
import { createBrowserSession } from './linkedin/browser-session.js';
import { createLinkedInRscProvider } from './providers/linkedin-rsc-provider.js';
import { createVoyagerClient } from './linkedin/voyager-client.js';
import { createHybridProfileProvider } from './providers/hybrid-profile-provider.js';

const config = readConfig();

let provider;
if (config.profileProvider === 'mock') {
  provider = createMockProfileProvider();
} else if (config.profileProvider === 'linkedin-rsc') {
  const browserSession = createBrowserSession(config.linkedin);
  provider = createLinkedInRscProvider({ browserSession });
} else if (config.profileProvider === 'linkedin-voyager') {
  const voyagerClient = createVoyagerClient({
    liAt: config.linkedin.liAt,
    jSessionId: config.linkedin.jSessionId,
    timeoutMs: config.requestTimeoutMs
  });
  const mockProvider = createMockProfileProvider();
  provider = createHybridProfileProvider({ voyagerClient, mockProvider, logger: true });
} else if (config.profileProvider === 'hybrid') {
  const voyagerClient = createVoyagerClient({
    liAt: config.linkedin.liAt,
    jSessionId: config.linkedin.jSessionId,
    timeoutMs: config.requestTimeoutMs
  });
  const browserSession = createBrowserSession(config.linkedin);
  const rscProvider = createLinkedInRscProvider({ browserSession });
  const mockProvider = createMockProfileProvider();

  provider = createHybridProfileProvider({
    voyagerClient,
    rscProvider,
    mockProvider,
    logger: true
  });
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
