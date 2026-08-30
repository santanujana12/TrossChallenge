import 'dotenv/config';
import { readConfig } from '../src/config.js';

const c = readConfig();
const cleanLiAt = c.linkedin.liAt.trim();
const cleanJSession = c.linkedin.jSessionId.trim().replace(/^["']|["']$/g, '');

const initialCookies = `li_at=${cleanLiAt}; JSESSIONID="${cleanJSession}"`;

async function fetchWithCookieJar(vanity) {
  console.log(`\n--- Fetching: ${vanity} ---`);
  const url = `https://www.linkedin.com/voyager/api/identity/dash/profiles?q=memberIdentity&memberIdentity=${vanity}&decorationId=com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-87`;

  let currentCookie = initialCookies;
  const headers = {
    'csrf-token': cleanJSession,
    'cookie': currentCookie,
    'x-restli-protocol-version': '2.0.0',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36',
    'accept': 'application/vnd.linkedin.normalized+json+2.1'
  };

  let res = await fetch(url, { headers, redirect: 'manual' });
  console.log('Step 1 status:', res.status);

  // If 302, capture Set-Cookie headers and follow 1 redirect
  if (res.status === 302 || res.status === 307) {
    const rawSetCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
    const newCookies = rawSetCookie.map(c => c.split(';')[0]).join('; ');
    if (newCookies) {
      currentCookie = `${currentCookie}; ${newCookies}`;
    }
    headers['cookie'] = currentCookie;
    const nextUrl = res.headers.get('location') || url;
    console.log('Following redirect to:', nextUrl.slice(0, 80));

    res = await fetch(nextUrl, { headers, redirect: 'manual' });
    console.log('Step 2 status:', res.status);
  }

  if (res.status === 200) {
    const json = await res.json();
    console.log('Success! Included entity count:', json.included?.length);
    return json;
  } else {
    console.log('Failed with status:', res.status);
  }
}

async function run() {
  await fetchWithCookieJar('satyanadella');
}

run();
