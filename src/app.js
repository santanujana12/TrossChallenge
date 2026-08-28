import Fastify from 'fastify';
import { validateProfileRequest } from './validation.js';

export function buildApp({ profileService, logger = false }) {
  const app = Fastify({ logger });

  app.get('/health', async () => ({ status: 'ok' }));

  app.post('/v1/profiles', async (request, reply) => {
    const validation = validateProfileRequest(request.body);
    if (!validation.ok) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', message: validation.message });
    }

    try {
      const data = await profileService.fetchProfile(validation.linkedinProfileUrl);
      return reply.code(200).send(data);
    } catch (error) {
      request.log.error(error, 'Profile retrieval failed');
      return reply.code(502).send({ error: 'PROFILE_RETRIEVAL_FAILED', message: 'Could not retrieve the LinkedIn profile.' });
    }
  });

  return app;
}
