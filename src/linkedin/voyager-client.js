import { extractPublicIdentifier } from './mapper.js';

export function createVoyagerClient({ liAt, jSessionId, userAgent, timeoutMs = 15_000 } = {}) {
  const cleanLiAt = liAt ? String(liAt).trim() : '';
  const cleanJSessionId = jSessionId ? String(jSessionId).trim().replace(/^"|"$/g, '').replace(/^'|'$/g, '') : '';

  const defaultUserAgent = userAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36';

  function getHeaders() {
    return {
      'csrf-token': cleanJSessionId,
      'x-restli-protocol-version': '2.0.0',
      'x-li-lang': 'en_US',
      'cookie': `li_at=${cleanLiAt}; JSESSIONID="${cleanJSessionId}"`,
      'user-agent': defaultUserAgent,
      'accept': 'application/vnd.linkedin.normalized+json+2.1',
      'accept-language': 'en-US,en;q=0.9',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin'
    };
  }

  async function fetchProfileData(linkedinProfileUrl) {
    if (!cleanLiAt || !cleanJSessionId) {
      throw new Error('LINKEDIN_LI_AT and LINKEDIN_JSESSIONID must be configured for Voyager API requests.');
    }

    const vanityName = extractPublicIdentifier(linkedinProfileUrl);
    if (!vanityName) {
      throw new Error(`Could not parse member vanity name from URL: ${linkedinProfileUrl}`);
    }

    const headers = getHeaders();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      // 1. Primary Dash API endpoint
      const dashUrl = `https://www.linkedin.com/voyager/api/identity/dash/profiles?q=memberIdentity&memberIdentity=${encodeURIComponent(vanityName)}&decorationId=com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-87`;

      const response = await fetch(dashUrl, {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal
      });

      if (response.status === 200) {
        const json = await response.json();
        return { ok: true, data: json, source: 'voyager-dash' };
      }

      // 2. Fallback legacy profileView endpoint
      const legacyUrl = `https://www.linkedin.com/voyager/api/identity/profiles/${encodeURIComponent(vanityName)}/profileView`;
      const legacyResponse = await fetch(legacyUrl, {
        method: 'GET',
        headers,
        redirect: 'manual',
        signal: controller.signal
      });

      if (legacyResponse.status === 200) {
        const json = await legacyResponse.json();
        return { ok: true, data: json, source: 'voyager-legacy' };
      }

      return {
        ok: false,
        status: response.status || legacyResponse.status,
        message: `Voyager API returned HTTP status ${response.status} / ${legacyResponse.status}`
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return { fetchProfileData };
}
