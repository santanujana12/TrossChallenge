import 'dotenv/config';
import { readConfig } from '../src/config.js';
import { chromium } from 'playwright';

const config = readConfig();

async function testOnlyLiAt() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36'
  });

  const liAt = config.linkedin.liAt?.trim();
  await context.addCookies([
    { name: 'li_at', value: liAt, domain: '.linkedin.com', path: '/' }
  ]);

  const page = await context.newPage();
  try {
    const res = await page.goto('https://www.linkedin.com/feed/', { timeout: 10000 });
    console.log('Only li_at Result:', res?.status(), page.url());
  } catch (err) {
    console.log('Only li_at Failed:', err.message);
  } finally {
    await browser.close();
  }
}

testOnlyLiAt();
