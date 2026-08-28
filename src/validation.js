const LINKEDIN_HOSTS = new Set(['linkedin.com', 'www.linkedin.com']);

export function validateProfileRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, message: 'Request body must be a JSON object.' };
  }

  if (typeof body.linkedinProfileUrl !== 'string') {
    return { ok: false, message: 'linkedinProfileUrl must be a string.' };
  }

  let url;
  try {
    url = new URL(body.linkedinProfileUrl);
  } catch {
    return { ok: false, message: 'linkedinProfileUrl must be a valid URL.' };
  }

  if (url.protocol !== 'https:' || !LINKEDIN_HOSTS.has(url.hostname.toLowerCase())) {
    return { ok: false, message: 'linkedinProfileUrl must be an HTTPS URL on linkedin.com.' };
  }

  if (!url.pathname.startsWith('/in/')) {
    return { ok: false, message: 'linkedinProfileUrl must point to a LinkedIn member profile (/in/...).' };
  }

  return { ok: true, linkedinProfileUrl: url.toString() };
}
