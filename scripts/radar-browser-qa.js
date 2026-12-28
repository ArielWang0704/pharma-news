const fs = require('fs');
const {chromium} = require('playwright');
const args = process.argv;
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const site = option('--site-url', process.env.SITE_URL);
if (!site) throw Error('SITE_URL required');
const m = JSON.parse(fs.readFileSync(option('--manifest', 'radar-release-manifest.json'), 'utf8'));
const check = (ok, message) => { if (!ok) throw Error(message); };

async function verify(p) {
  const url = new URL(site);
  url.searchParams.set('qa', Date.now());
  await p.goto(url.href, {waitUntil:'networkidle', timeout:30000});
  check((await p.locator('.updated').innerText()).includes(m.display_date), 'date not rendered');
  const cards = p.locator('.focus-card');
  check(await p.locator('[data-weekly-toggle]').count() === m.focus.length, 'weekly card count mismatch');
  const metrics = (await p.locator('#weeklyMetrics b').allTextContents()).map(Number);
  check(metrics[0] === m.focus.length && metrics[1] === m.new_event_count,
    'weekly metrics mismatch: ' + metrics.join('/'));
  const sources = new Map();
  const lengths = [];
  for (const [i,f] of m.focus.entries()) {
    const card = cards.nth(i);
    check(await card.getAttribute('data-id') === f.id && (await card.locator('h3').innerText()).trim() === f.title,
      'focus ID/title mismatch ' + f.id);
    await card.locator('[data-weekly-toggle]').click();
    const detail = card.locator('.weekly-detail');
    check(await detail.isVisible(), 'detail not expanded ' + f.id);
    const paragraphs = await detail.locator('.reader-section p:visible').allInnerTexts();
    const length = paragraphs.join('').length;
    lengths.push(length);
    check(length >= m.required_research.min_detail_chars, 'deep dive too short ' + f.id);
    check((await detail.innerText()).includes('来源与交叉验证'), 'sources not rendered ' + f.id);
    const links = await detail.locator('a.source-link:visible').evaluateAll(els => els.map(e => e.href));
    check(new Set(links).size >= m.required_research.min_sources, 'too few source links ' + f.id);
    sources.set(f.id, links);
  }
  await p.locator('[data-sheet="themes"]').click();
  check(await p.locator('.evidence-row').count() >= m.focus.length, 'Evidence not rendered');
  for (const f of m.focus) {
    const links = await p.locator('a.evidence-row:visible').filter({hasText:f.title})
      .evaluateAll(els => els.filter(e => e.querySelector('.evidence-note')?.innerText.trim()).map(e => e.href));
    check(links.some(href => sources.get(f.id).includes(href)), 'focus Evidence missing or unlinked ' + f.id);
  }
  await p.locator('[data-sheet="events"]').click();
  const rows = p.locator('#eventList .event-card');
  const ids = await rows.evaluateAll(els => els.map(e => e.dataset.id));
  const all = new Set(ids), previous = new Set(m.historical_event_ids);
  check(all.size === ids.length && all.size === previous.size + m.new_event_count, 'archive count mismatch');
  for (const id of previous) check(all.has(id), 'archive missing ' + id);
  const current = ids.filter(id => !previous.has(id));
  const flagged = await rows.evaluateAll(els => els.filter(e => e.querySelector('.chip.v')).map(e => e.dataset.id));
  check(metrics[2] === flagged.filter(id => current.includes(id)).length, 'high relevance metric mismatch');
  await p.locator('#viatrisOnly').check();
  const filtered = await rows.evaluateAll(els => els.map(e => e.dataset.id));
  check(JSON.stringify(filtered) === JSON.stringify(flagged), 'high relevance filter mismatch');
  await p.locator('#viatrisOnly').uncheck();
  for (const s of m.browser_search_terms) {
    await p.locator('#search').fill(s.term);
    check(await p.locator('.event-card[data-id="' + s.expected_id + '"]:visible').count() === 1, 'search failed ' + s.term);
  }
  return {width:p.viewportSize().width, metrics, lengths, archive:ids.length};
}

(async () => {
  const browser = await chromium.launch({headless:true});
  const results = [];
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({viewport:{width,height:844}});
      let last;
      for (let i = 0; i < 24; i++) {
        try { results.push(await verify(page)); last = null; break; }
        catch (err) {
          last = err;
          if (i === 0) console.warn('First attempt:', err.message);
          if (i < 23) await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }
      if (last) throw last;
      await page.close();
    }
    console.log(JSON.stringify({result:'PASS',site_url:site,release_date:m.release_date,
      focus_ids:m.focus.map(f => f.id),search_terms:m.browser_search_terms.map(s => s.term),results},null,2));
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
