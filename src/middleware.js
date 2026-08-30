/**
 * Security and resilience middleware for Fastify:
 * - API key authentication guard
 * - In-memory sliding-window rate limiter
 * - Request timeout wrapper
 * - Redacted error sanitizer
 */

export function TimeoutError(message = 'Request timed out.') {
  const err = new Error(message);
  err.name = 'TimeoutError';
  Object.setPrototypeOf(err, TimeoutError.prototype);
  return err;
}
TimeoutError.prototype = Object.create(Error.prototype);
TimeoutError.prototype.constructor = TimeoutError;

/**
 * Creates a preHandler hook to validate the API key if configured.
 * @param {string|null} apiKey
 */
export function createApiKeyGuard(apiKey) {
  if (!apiKey) {
    return async () => {}; // Auth disabled in development / unconfigured mode
  }

  return async (request, reply) => {
    const rawAuth = request.headers['x-api-key'] || request.headers['authorization'];
    let providedKey = null;

    if (rawAuth) {
      if (typeof rawAuth === 'string') {
        providedKey = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : rawAuth.trim();
      }
    }

    if (!providedKey || providedKey !== apiKey) {
      return reply.code(401).send({
        error: 'UNAUTHORIZED',
        message: 'A valid API key must be provided in the X-API-Key or Authorization header.'
      });
    }
  };
}

/**
 * Creates an in-memory sliding-window rate limiter preHandler hook.
 * @param {object} options
 * @param {number} [options.max=30]
 * @param {number} [options.windowMs=60000]
 */
export function createRateLimiter({ max = 30, windowMs = 60_000 } = {}) {
  const store = new Map();

  // Periodic cleanup of expired window records
  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, record] of store.entries()) {
      if (now > record.resetTime) {
        store.delete(key);
      }
    }
  }, Math.max(windowMs, 30_000)); //30seconds

  // Allow Node process to exit without waiting on the cleanup timer
  if (cleanupInterval.unref) cleanupInterval.unref();

  return async (request, reply) => {
    const ip = request.ip || request.headers['x-forwarded-for'] || '127.0.0.1';
    const now = Date.now();

    let record = store.get(ip);
    if (!record || now > record.resetTime) {
      record = { count: 1, resetTime: now + windowMs };
      store.set(ip, record);
    } else {
      record.count += 1;
    }

    const remaining = Math.max(0, max - record.count);
    const resetSeconds = Math.ceil((record.resetTime - now) / 1000);

    reply.header('X-RateLimit-Limit', max);
    reply.header('X-RateLimit-Remaining', remaining);
    reply.header('X-RateLimit-Reset', resetSeconds);

    if (record.count > max) {
      reply.header('Retry-After', resetSeconds);
      return reply.code(429).send({
        error: 'RATE_LIMIT_EXCEEDED',
        message: `Rate limit exceeded. Maximum ${max} requests per ${Math.round(windowMs / 1000)} seconds allowed.`
      });
    }
  };
}

/**
 * Executes an async promise with a timeout limit.
 * @template T
 * @param {Promise<T>} promise
 * @param {number} timeoutMs
 * @param {string} [errorMessage]
 * @returns {Promise<T>}
 */
export async function withTimeout(promise, timeoutMs, errorMessage = 'The profile retrieval operation timed out.') {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new TimeoutError(errorMessage));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sanitizes error messages to prevent leaking session tokens, cookies, or secrets.
 * @param {Error|any} error
 * @returns {string}
 */
export function sanitizeErrorMessage(error) {
  if (!error) return 'An unexpected error occurred.';
  const message = error.message || String(error);

  // Remove any occurrences of cookie values, tokens, or URL query parameters
  return message
    .replace(/(li_at|JSESSIONID|session|token|key)=[^\s&;]+/gi, '$1=[REDACTED]')
    .replace(/(?:Bearer\s+)[A-Za-z0-9_.-]+/gi, 'Bearer [REDACTED]')
    .replace(/(\?|&)(?:[^=]+=[^&]*)/g, '$1[REDACTED]');
}
