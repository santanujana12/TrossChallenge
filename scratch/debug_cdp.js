import 'dotenv/config';
import { chromium } from 'playwright';

/**
 * This script connects to YOUR running Chrome browser directly.
 *
 * HOW TO USE:
 * 1. Close ALL Chrome windows completely
 * 2. Open Chrome with remote debugging enabled by running this command
 *    in a NEW PowerShell/CMD terminal:
 *
 *    chrome.exe --remote-debugging-port=9222
 *
 *    (Or for Edge: msedge.exe --remote-debugging-port=9222)
 *
 * 3. In that Chrome window, go to linkedin.com and make sure you're logged in
 * 4. Then run this script: node scratch/debug_cdp.js
 */

async function run() {
  console.log('Connecting to Chrome on localhost:9222...');
  let browser;
  try {
    browser = await chromium.connectOverCDP('http://localhost:9222');
  } catch (err) {
    console.error('\nCould not connect to Chrome. Make sure you started Chrome with:');
    console.error('  chrome.exe --remote-debugging-port=9222\n');
    console.error('Error:', err.message);
    return;
  }

  console.log('Connected! Contexts:', browser.contexts().length);
  const context = browser.contexts()[0];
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
      console.error('BLOCKED: Redirected to login/checkpoint page. Make sure you are logged into LinkedIn in this Chrome.');
      await page.close();
      return;
    }

    console.log('Page title:', await page.title());
    await page.waitForTimeout(5000);

    // Extract profile data from DOM
    const domData = await page.evaluate(() => {
      const result = {};
      const h1 = document.querySelector('h1');
      if (h1) result.fullName = h1.textContent.trim();

      const headline = document.querySelector('.text-body-medium.break-words');
      if (headline) result.headline = headline.textContent.trim();

      const loc = document.querySelector('.text-body-small.inline.t-black--light.break-words');
      if (loc) result.location = loc.textContent.trim();

      const img = document.querySelector('img.pv-top-card-profile-picture__image--show, img.pv-top-card-profile-picture__image');
      if (img) result.profilePictureUrl = img.src;

      // JSON-LD
      const jsonLd = document.querySelectorAll('script[type="application/ld+json"]');
      for (const s of jsonLd) {
        try {
          const parsed = JSON.parse(s.textContent);
          if (parsed['@type'] === 'Person') result.jsonLd = parsed;
        } catch {}
      }

      result._htmlLength = document.documentElement.outerHTML.length;
      result._sectionIds = Array.from(document.querySelectorAll('section [id]')).map(e => e.id);
      return result;
    });

    console.log('\n=== DOM Data ===');
    console.log(JSON.stringify(domData, null, 2));

    // Scroll down
    console.log('\nScrolling...');
    await page.evaluate(async () => {
      for (let i = 0; i < 20; i++) {
        window.scrollBy(0, 400);
        await new Promise(r => setTimeout(r, 300));
      }
    });
    await page.waitForTimeout(5000);

    console.log(`\nTotal Flight responses captured: ${captured.length}`);
    for (const c of captured) {
      console.log(`  ${c.url.slice(0, 120)} (${c.size} bytes)`);
    }

    await page.close();
  } catch (err) {
    console.error('Error:', err.message);
    try { await page.close(); } catch {}
  }
}

run().catch(console.error);
