import { chromium } from 'playwright';

const COMPONENT_PATH = '/flagship-web/rsc-action/actions/component';

export class LinkedInSessionError extends Error {
  constructor(message) {
    super(message);
    this.name = 'LinkedInSessionError';
  }
}

export function buildLinkedInCookies({ liAt, jSessionId }) {
  if (!liAt || !jSessionId) {
    throw new LinkedInSessionError('LINKEDIN_LI_AT and LINKEDIN_JSESSIONID must both be configured.');
  }

  return [
    { name: 'li_at', value: liAt, domain: '.linkedin.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
    { name: 'JSESSIONID', value: jSessionId, domain: '.linkedin.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' }
  ];
}

/**
 * Opens an authorized LinkedIn profile in a clean, short-lived browser context
 * and captures only the SDUI component response bodies. It never writes a
 * browser profile, cookies, request headers, or component payloads to disk.
 */
export class LinkedInBrowserSession {
  constructor({ liAt, jSessionId, executablePath, headless = true, settleMs = 6_000 }) {
    this.cookies = buildLinkedInCookies({ liAt, jSessionId });
    this.executablePath = executablePath;
    this.headless = headless;
    this.settleMs = settleMs;
  }

  async captureProfileComponents(linkedinProfileUrl) {
    const browser = await chromium.launch({
      headless: this.headless,
      ...(this.executablePath ? { executablePath: this.executablePath } : {})
    });

    try {
      const context = await browser.newContext();
      await context.addCookies(this.cookies);
      const page = await context.newPage();
      const captured = [];
      const bodyReads = [];

      page.on('response', (response) => {
        if (!response.url().includes(COMPONENT_PATH)) return;
        bodyReads.push((async () => {
          const headers = await response.allHeaders();
          if (!headers['content-type']?.includes('application/octet-stream')) return;
          captured.push({ url: response.url(), body: (await response.body()).toString('utf8') });
        })());
      });

      await page.goto(linkedinProfileUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      if (page.url().includes('/login')) {
        throw new LinkedInSessionError('LinkedIn session is invalid or has expired. Refresh the local session secrets.');
      }

      await page.waitForTimeout(this.settleMs);
      await Promise.all(bodyReads);
      if (captured.length === 0) {
        throw new LinkedInSessionError('No profile component responses were captured. LinkedIn may have changed its page flow.');
      }
      return captured;
    } finally {
      await browser.close();
    }
  }
}
