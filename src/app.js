import Fastify from 'fastify';
import {
  createApiKeyGuard,
  createRateLimiter,
  sanitizeErrorMessage,
  TimeoutError,
  withTimeout
} from './middleware.js';
import { validateProfileRequest } from './validation.js';

export function buildApp({ profileService, config = {}, logger = false }) {
  const app = Fastify({ logger });

  const apiKeyGuard = createApiKeyGuard(config.apiKey);
  const rateLimiter = createRateLimiter({
    max: config.rateLimitMax || 30,
    windowMs: config.rateLimitWindowMs || 60_000
  });
  const timeoutMs = config.requestTimeoutMs || 45_000;

  app.get('/health', async () => ({ status: 'ok' }));

  app.post(
    '/v1/profiles',
    { preHandler: [apiKeyGuard, rateLimiter] },
    async (request, reply) => {
      const validation = validateProfileRequest(request.body);
      if (!validation.ok) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: validation.message
        });
      }

      try {
        const data = await withTimeout(
          profileService.fetchProfile(validation.linkedinProfileUrl),
          timeoutMs
        );
        return reply.code(200).send(data);
      } catch (error) {
        if (error instanceof TimeoutError) {
          request.log.warn({ timeoutMs }, 'Profile retrieval timed out');
          return reply.code(504).send({
            error: 'GATEWAY_TIMEOUT',
            message: 'Profile retrieval timed out. The page or network took too long to respond.'
          });
        }

        const safeMessage = sanitizeErrorMessage(error);
        request.log.error({ err: safeMessage }, 'Profile retrieval failed');
        return reply.code(502).send({
          error: 'PROFILE_RETRIEVAL_FAILED',
          message: 'Could not retrieve the LinkedIn profile.',
          details: safeMessage
        });
      }
    }
  );

  return app;
}
