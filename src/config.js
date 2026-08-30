export function readConfig(environment = process.env) {
  const port = Number(environment.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const positiveInt = (name, value, fallback) => {
    const parsed = Number(value || fallback);
    if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`${name} must be a positive integer.`);
    return parsed;
  };
  const rateLimitMax = positiveInt('RATE_LIMIT_MAX', environment.RATE_LIMIT_MAX, 30);
  const rateLimitWindowMs = positiveInt('RATE_LIMIT_WINDOW_MS', environment.RATE_LIMIT_WINDOW_MS, 60_000);
  const requestTimeoutMs = positiveInt('REQUEST_TIMEOUT_MS', environment.REQUEST_TIMEOUT_MS, 45_000);

  return {
    host: environment.HOST || '0.0.0.0',
    port,
    profileProvider: environment.PROFILE_PROVIDER || 'mock',
    apiKey: environment.API_KEY || null,
    rateLimitMax,
    rateLimitWindowMs,
    requestTimeoutMs,
    linkedin: {
      liAt: environment.LINKEDIN_LI_AT || null,
      jSessionId: environment.LINKEDIN_JSESSIONID || null,
      executablePath: environment.CHROMIUM_EXECUTABLE_PATH || undefined,
      headless: environment.BROWSER_HEADLESS !== 'false'
    }
  };
}
