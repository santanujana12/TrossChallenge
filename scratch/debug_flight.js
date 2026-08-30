import 'dotenv/config';
import { readConfig } from '../src/config.js';
import { chromium } from 'playwright';

const config = readConfig();

async function run() {
  const liAt = config.linkedin.liAt?.trim();
  const rawJSession = config.linkedin.jSessionId?.trim();
  const cleanJSession = rawJSession?.replace(/^["']|["']$/g, '');

  console.log('Launching visible browser (headless=false) for debugging...');

  const browser = await chromium.launch({
    headless: false,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox'
    ]
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 900 },
    locale: 'en-US'
  });

  // Inject anti-detection scripts
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    window.chrome = { runtime: {} };
  });

  await context.addCookies([
    { name: 'li_at', value: liAt, domain: '.linkedin.com', path: '/', httpOnly: true, secure: true, sameSite: 'None' },
    { name: 'JSESSIONID', value: `"${cleanJSession}"`, domain: '.linkedin.com', path: '/', httpOnly: false, secure: true, sameSite: 'None' }
  ]);

  const page = await context.newPage();

  const captured = [];
  page.on('response', async (res) => {
    const url = res.url();
    if (url.includes('/rsc-action/') || url.includes('component')) {
      try {
        const ct = (await res.allHeaders())['content-type'] || '';
        if (ct.includes('octet-stream')) {
          const body = (await res.body()).toString('utf8');
          captured.push({ url, body, size: body.length });
          console.log(`[CAPTURED] ${url.slice(0, 100)}... (${body.length} bytes)`);
        }
      } catch {}
    }
  });

  const profileUrl = process.argv[2] || 'https://www.linkedin.com/in/manav-mehta13/';
  console.log('Navigating to:', profileUrl);

  try {
    const res = await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    console.log('Status:', res?.status(), 'URL:', page.url());

    if (page.url().includes('/login') || page.url().includes('/checkpoint/')) {
      console.error('BLOCKED: Redirected to login/checkpoint page');
      console.log('Current URL:', page.url());
      await page.waitForTimeout(10000);
      await browser.close();
      return;
    }

    console.log('Page title:', await page.title());

    // Wait for content to load
    await page.waitForTimeout(5000);

    // Extract data directly from the DOM
    const domData = await page.evaluate(() => {
      const result = {};

      // Name
      const h1 = document.querySelector('h1');
      if (h1) result.fullName = h1.textContent.trim();

      // Headline
      const headline = document.querySelector('.text-body-medium.break-words');
      if (headline) result.headline = headline.textContent.trim();

      // Location
      const loc = document.querySelector('.text-body-small.inline.t-black--light.break-words');
      if (loc) result.location = loc.textContent.trim();

      // About
      const aboutSection = document.querySelector('#about');
      if (aboutSection) {
        const aboutParent = aboutSection.closest('section');
        if (aboutParent) {
          const spans = aboutParent.querySelectorAll('.inline-show-more-text span[aria-hidden="true"]');
          if (spans.length > 0) result.about = spans[0].textContent.trim();
        }
      }

      // Profile picture
      const img = document.querySelector('img.pv-top-card-profile-picture__image--show');
      if (img) result.profilePictureUrl = img.src;

      // Experience
      const expSection = document.querySelector('#experience');
      if (expSection) {
        const section = expSection.closest('section');
        if (section) {
          const items = section.querySelectorAll('li.artdeco-list__item');
          result.experience = [];
          for (const item of items) {
            const spans = item.querySelectorAll('.mr1.t-bold span[aria-hidden="true"], .t-14.t-normal span[aria-hidden="true"], .t-14.t-normal.t-black--light span[aria-hidden="true"]');
            const texts = Array.from(spans).map(s => s.textContent.trim()).filter(Boolean);
            if (texts.length > 0) result.experience.push(texts);
          }
        }
      }

      // Education
      const eduSection = document.querySelector('#education');
      if (eduSection) {
        const section = eduSection.closest('section');
        if (section) {
          const items = section.querySelectorAll('li.artdeco-list__item');
          result.education = [];
          for (const item of items) {
            const spans = item.querySelectorAll('.mr1.hoverable-link-text.t-bold span[aria-hidden="true"], .t-14.t-normal span[aria-hidden="true"]');
            const texts = Array.from(spans).map(s => s.textContent.trim()).filter(Boolean);
            if (texts.length > 0) result.education.push(texts);
          }
        }
      }

      // Skills
      const skillsSection = document.querySelector('#skills');
      if (skillsSection) {
        const section = skillsSection.closest('section');
        if (section) {
          const items = section.querySelectorAll('li.artdeco-list__item');
          result.skills = [];
          for (const item of items) {
            const name = item.querySelector('.mr1.t-bold span[aria-hidden="true"], .mr1.hoverable-link-text.t-bold span[aria-hidden="true"]');
            if (name) result.skills.push(name.textContent.trim());
          }
        }
      }

      // JSON-LD
      const jsonLd = document.querySelectorAll('script[type="application/ld+json"]');
      for (const s of jsonLd) {
        try {
          const parsed = JSON.parse(s.textContent);
          if (parsed['@type'] === 'Person') {
            result.jsonLd = parsed;
          }
        } catch {}
      }

      // Page HTML length for diagnostics
      result._htmlLength = document.documentElement.outerHTML.length;

      return result;
    });

    console.log('\n=== DOM Data ===');
    console.log(JSON.stringify(domData, null, 2));
    console.log(`\nCaptured ${captured.length} Flight responses`);

    // Scroll to trigger lazy loading
    console.log('\nScrolling to trigger lazy loads...');
    await page.evaluate(async () => {
      for (let i = 0; i < 20; i++) {
        window.scrollBy(0, 400);
        await new Promise(r => setTimeout(r, 300));
      }
    });
    await page.waitForTimeout(5000);

    // Re-extract after scroll
    const afterScroll = await page.evaluate(() => {
      const sections = [];
      document.querySelectorAll('section').forEach(s => {
        const id = s.querySelector('[id]');
        sections.push(id?.id || 'unnamed');
      });
      return { sections, totalCaptured: document.querySelectorAll('li.artdeco-list__item').length };
    });
    console.log('\nSections found after scroll:', afterScroll);
    console.log(`Total Flight responses captured: ${captured.length}`);

    // Keep browser open for 15 seconds for visual inspection
    console.log('\nBrowser will stay open for 15 seconds...');
    await page.waitForTimeout(15000);

  } catch (err) {
    console.error('Error:', err.message);
    await page.waitForTimeout(10000);
  } finally {
    await browser.close();
  }
}

run().catch(console.error);
