import { webkit } from 'playwright';

const queries = [
  ['como funciona motor elétrico', 'kagi'],
  ['receita pão de queijo', 'google'],
  ['capitais do nordeste brasileiro', 'google'],
];
const origins = { kagi: 'https://kagi.com', google: 'https://www.google.com' };

function markFirstTitle() {
  const selector = location.hostname === 'kagi.com' ? 'h3.__sri-title-box' : '#rso a h3';
  const observer = new MutationObserver(() => {
    if (![...document.querySelectorAll(selector)].some((title) => title.textContent.trim())) return;
    performance.mark('first-result-title');
    observer.disconnect();
  });
  observer.observe(document, { childList: true, subtree: true, characterData: true });
}

async function measure(page, engine, query) {
  const url = new URL('/search', origins[engine]);
  url.searchParams.set('q', query);
  const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 15_000 });
  const current = new URL(page.url());
  if (!response?.ok() || current.origin !== url.origin || current.pathname !== url.pathname) {
    throw new Error(`${engine}: no search results page (unexpected redirect or HTTP error)`);
  }
  try {
    await page.waitForFunction(() => performance.getEntriesByName('first-result-title').length > 0, null, {
      timeout: 5000,
    });
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    throw new Error(`${engine}: no nonempty result title found. Check for a consent or verification page, or a changed selector.`);
  }
  return page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0];
    const firstTitle = performance.getEntriesByName('first-result-title')[0];
    return {
      ttfbMs: Math.round(navigation.responseStart),
      htmlCompleteMs: Math.round(navigation.responseEnd),
      firstTitleDomMs: Math.round(firstTitle.startTime),
    };
  });
}

export async function runSearchTiming(browser) {
  const context = await browser.newContext();
  try {
    await context.addInitScript(markFirstTitle);
    const pages = { kagi: await context.newPage(), google: await context.newPage() };
    for (const [query, first] of queries) {
      const second = first === 'kagi' ? 'google' : 'kagi';
      const results = {
        [first]: await measure(pages[first], first, query),
        [second]: await measure(pages[second], second, query),
      };
      console.log(JSON.stringify({ query, first, ...results }));
    }
  } finally {
    await context.close();
  }
}

if (import.meta.main) {
  const browser = await webkit.launch({ headless: false });
  try {
    await runSearchTiming(browser);
  } finally {
    await browser.close();
  }
}
