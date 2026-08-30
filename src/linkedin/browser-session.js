import { chromium } from 'playwright';

const COMPONENT_PATH = '/flagship-web/rsc-action/actions/component';
const MAX_COMPONENT_BYTES = 1_000_000;
const PROFILE_COMPONENTS = /profileCards(?:AboveActivity|ExperienceOnly|BelowActivityPart)/;

export function LinkedInSessionError(message) {
  const err = new Error(message);
  err.name = 'LinkedInSessionError';
  Object.setPrototypeOf(err, LinkedInSessionError.prototype);
  return err;
}
LinkedInSessionError.prototype = Object.create(Error.prototype);
LinkedInSessionError.prototype.constructor = LinkedInSessionError;

export function buildLinkedInCookies({ liAt, jSessionId }) {
  if (!liAt || !jSessionId) {
    throw new LinkedInSessionError('LINKEDIN_LI_AT and LINKEDIN_JSESSIONID must both be configured.');
  }

  const cleanLiAt = String(liAt).trim();
  const cleanJSessionId = String(jSessionId).trim().replace(/^["']|["']$/g, '');

  return [
    { name: 'li_at', value: cleanLiAt, domain: '.linkedin.com', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' },
    { name: 'JSESSIONID', value: `"${cleanJSessionId}"`, domain: '.linkedin.com', path: '/', httpOnly: false, secure: true, sameSite: 'Lax' }
  ];
}

/**
 * Functional factory for managing short-lived, isolated LinkedIn browser sessions.
 * Injects session cookies strictly in memory, performs viewport smooth scrolling,
 * and intercepts SDUI Flight component responses.
 */
export function createBrowserSession({ liAt, jSessionId, executablePath, headless = true, settleMs = 6_000 } = {}) {
  const cookies = buildLinkedInCookies({ liAt, jSessionId });

  async function captureProfileComponents(linkedinProfileUrl) {
    const browser = await chromium.launch({
      headless,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-setuid-sandbox'
      ],
      ...(executablePath ? { executablePath } : {})
    });

    try {
      const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
        viewport: { width: 1440, height: 900 },
        locale: 'en-US'
      });

      await context.addCookies(cookies);
      const page = await context.newPage();
      const captured = [];
      const bodyReads = [];

      page.on('response', (response) => {
        if (!response.url().includes(COMPONENT_PATH)) return;
        bodyReads.push((async () => {
          if (!PROFILE_COMPONENTS.test(new URL(response.url()).searchParams.get('componentId') || '')) return;
          const headers = await response.allHeaders();
          if (!headers['content-type']?.includes('application/octet-stream')) return;
          const body = await response.body();
          if (body.length <= MAX_COMPONENT_BYTES) captured.push({ url: response.url(), body: body.toString('utf8') });
        })().catch(() => {}));
      });

      try {
        await page.goto(linkedinProfileUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      } catch (navError) {
        if (navError.message?.includes('ERR_TOO_MANY_REDIRECTS')) {
          throw new LinkedInSessionError('LinkedIn rejected the session (ERR_TOO_MANY_REDIRECTS). Your LINKEDIN_LI_AT or LINKEDIN_JSESSIONID cookie has expired or was invalidated. Please refresh your cookies from an active LinkedIn browser tab.');
        }
        throw navError;
      }

      if (page.url().includes('/login') || page.url().includes('/checkpoint/')) {
        throw new LinkedInSessionError('LinkedIn session is invalid or has expired. Refresh the local session secrets.');
      }

      // Scroll smoothly down the page to trigger below-the-fold component requests
      try {
        await page.evaluate(async () => {
          const distance = 400;
          const delay = 100;
          for (let steps = 0; steps < 30 && document.scrollingElement.scrollTop + window.innerHeight < document.scrollingElement.scrollHeight; steps += 1) {
            document.scrollingElement.scrollBy(0, distance);
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        });
      } catch {
        // Continue if evaluation fails
      }

      await page.waitForTimeout(settleMs);
      await Promise.all(bodyReads);

      // Extract supplementary structured data from page (JSON-LD and DOM)
      let pageData = null;
      try {
        pageData = await page.evaluate(() => {
          const data = {};
          // 1. JSON-LD Person schema
          const jsonLdScripts = document.querySelectorAll('script[type="application/ld+json"]');
          for (const script of jsonLdScripts) {
            try {
              const parsed = JSON.parse(script.textContent);
              const person = parsed['@type'] === 'Person' ? parsed : (Array.isArray(parsed['@graph']) ? parsed['@graph'].find((g) => g['@type'] === 'Person') : null);
              if (person) {
                if (person.name) data.fullName = person.name;
                if (person.jobTitle) data.headline = person.jobTitle;
                if (person.image) data.profilePictureUrl = typeof person.image === 'string' ? person.image : person.image.contentUrl;
                if (person.description) data.about = person.description;
                if (person.address) {
                  data.location = [person.address.addressLocality, person.address.addressRegion, person.address.addressCountry].filter(Boolean).join(', ');
                }
              }
            } catch {
              // Ignore invalid script content
            }
          }

          // 2. DOM text fallbacks
          const h1 = document.querySelector('h1.text-heading-xlarge, h1.top-card-layout__title, h1');
          if (h1 && !data.fullName) data.fullName = h1.textContent.trim();

          const headlineEl = document.querySelector('.text-body-medium.break-words, .top-card-layout__headline');
          if (headlineEl && !data.headline) data.headline = headlineEl.textContent.trim();

          const locationEl = document.querySelector('.text-body-small.inline.t-black--light.break-words, .top-card__subline-item');
          if (locationEl && !data.location) data.location = locationEl.textContent.trim();

          const imgEl = document.querySelector('img.pv-top-card-profile-picture__image, img.top-card-layout__entity-image');
          if (imgEl && imgEl.src && !data.profilePictureUrl) data.profilePictureUrl = imgEl.src;

          return data;
        });
      } catch {
        pageData = null;
      }

      if (captured.length === 0 && !pageData?.fullName) {
        throw new LinkedInSessionError('No profile component responses or page structures were captured. LinkedIn may have changed its page flow or blocked the session.');
      }

      return { responses: captured, pageData };
    } finally {
      await browser.close();
    }
  }

  return { captureProfileComponents };
}

// Backward-compatibility alias
export const LinkedInBrowserSession = createBrowserSession;
