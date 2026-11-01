// End-to-end: real Chromium + the built extension + the demo site + a harness on a throwaway ledger.
// Usage: bun run scripts/e2e.ts [--headed] [--live]

import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Page } from 'playwright';
import { HARNESS_ORIGIN, HARNESS_PORT, authHeader, type Block, type CurrentContextResponse } from '../core';
import { startHarness } from '../daemon/server';
import { startDemo } from '../demo/serve';
import { capsuleText, launch, openSlip, pairWith, ROOT, searchThenOpen as openFrom, type TacitBrowser } from './browser';

const headed = process.argv.includes('--headed');
const live = process.argv.includes('--live');
const shots = join(ROOT, 'docs/screenshots');
mkdirSync(shots, { recursive: true });

await Bun.$`bun run ${join(ROOT, 'scripts/build.ts')}`.quiet();

const home = mkdtempSync(join(tmpdir(), 'tacit-e2e-'));
const harness = startHarness({ port: HARNESS_PORT, home, env: { TACIT_HOME: home } });
const demo = startDemo({ port: 0 });
const site = demo.url.replace(/\/$/, '');

const results: { name: string; ok: boolean; detail: string }[] = [];
function check(name: string, ok: boolean, detail = ''): void {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? `  · ${detail}` : ''}`);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: join(shots, `${name}.png`) });
}

/** Screenshots go into a public repo: no local paths in them. */
async function maskPaths(page: Page): Promise<void> {
  const swaps: [string, string][] = [[realpathSync(home), '~/.tacit'], [home, '~/.tacit'], [homedir(), '~']];
  await page.evaluate((pairs) => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      let text = n.textContent ?? '';
      for (const [from, to] of pairs) text = text.split(from).join(to);
      if (text !== n.textContent) n.textContent = text;
    }
  }, swaps);
}

async function closeSlip(page: Page): Promise<void> {
  await page.mouse.move(40, 40);
  await page.waitForTimeout(450);
}

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY));
/** A confirmation shows in the line itself, for a few seconds. */
const toastText = (page: Page) => page.locator('tacit-capsule .tc[data-note] .line').innerText().then((s) => s.replace(/\s+/g, ' ').trim());

async function api<T>(path: string): Promise<T> {
  return (await fetch(`${HARNESS_ORIGIN}${path}`, { headers: authHeader(harness.token) })).json() as Promise<T>;
}

const searchThenOpen = (page: Page, query: string, target: string) => openFrom(page, site, query, target);

async function searchFlow(page: Page): Promise<void> {
  await page.goto(`${site}/search.html?q=decision+latency`);
  const line = await capsuleText(page);
  let blocks: Block[] = [];
  for (let i = 0; i < 10 && blocks.length < 5; i++) {
    await page.waitForTimeout(300);
    blocks = (await api<CurrentContextResponse>('/v1/context/current')).page?.blocks ?? [];
  }
  check('search: the results are read as results, title and snippet each', blocks.length >= 5 && blocks.every((b) => b.kind === 'item') && blocks[0]!.text.includes(' — '), `${blocks.length} · ${blocks[0]?.text.slice(0, 60)}`);
  const titles = blocks.map((b) => b.text.split(' — ')[0]!.slice(0, 24));
  check('search: the next step opens a result, never scrolls to one or searches again', /^Open /.test(line) && titles.some((t) => line.includes(t)), line);
}

async function articleFlow(page: Page): Promise<void> {
  await searchThenOpen(page, 'decision latency', 'article.html');
  const line = await capsuleText(page);
  check('article: the line suggests jumping to the latency section', /Latency/.test(line), line);
  check('article: the line says where the prediction came from', line.includes('from your search'), line);
  const highlights = await page.locator('[data-tacit-hl]').count();
  check('article: answers are highlighted in the page', highlights > 0, `${highlights} passages`);
  await shot(page, 'article-line');

  await openSlip(page);
  const head = (await page.locator('tacit-capsule .line').innerText()).replace(/\s+/g, ' ').trim();
  const slip = (await page.locator('tacit-capsule .slip').innerText()).replace(/\s+/g, ' ');
  check('article: open, the line holds your intent in your words and where it came from', head.startsWith('decision latency') && head.includes('from your search'), head);
  check('article: the slip lists the steps once, not again in the line', slip.includes('Jump to') && !head.includes('Jump to'), slip.slice(0, 120));
  await shot(page, 'article-slip');
  await closeSlip(page);

  const y0 = await scrollY(page);
  await page.keyboard.press('Alt+Enter');
  await page.waitForTimeout(1100);
  const y1 = await scrollY(page);
  check('jump: ⌥↵ scrolls to the answer', y1 > y0 + 200, `${y0} → ${y1}`);
  const note = await toastText(page);
  check('jump: the line confirms and offers undo', /^Jumped to .*Undo$/.test(note), note);
  await shot(page, 'article-jump');
  // Read the answer for a while, as people do: the passages in the middle of the screen become context.
  await page.waitForTimeout(9000);

  await page.keyboard.press('Alt+Shift+KeyZ');
  await page.waitForTimeout(1100);
  const y2 = await scrollY(page);
  check('undo: ⌥⇧Z goes back to where you were', Math.abs(y2 - y0) < 60, `${y1} → ${y2}`);

  await page.keyboard.press('Alt+Shift+KeyF');
  await page.waitForTimeout(400);
  const focused = await page.evaluate(() => document.documentElement.hasAttribute('data-tacit-focus'));
  const dimmed = await page.locator('[data-tacit-dim]').count();
  check('focus: ⌥⇧F dims what does not match', focused && dimmed > 0, `${dimmed} blocks dimmed`);
  await page.locator('[data-tacit-hl]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await shot(page, 'article-focus');
  await page.keyboard.press('Alt+Shift+KeyF');

  await page.keyboard.press('Alt+Shift+KeyC');
  await page.waitForTimeout(700);
  const packet = await page.evaluate(() => navigator.clipboard.readText());
  check('handoff: ⌥⇧C puts a context packet on the clipboard', packet.startsWith('# Context: '), packet.split('\n')[0] ?? '');
  check('handoff: the packet says how you got here', packet.includes('searched “decision latency”'));
  const lingered = packet.split('\n').filter((l) => l.startsWith('- read closely')).join('\n');
  check('handoff: the packet has the passage you lingered on', /latency|milliseconds/i.test(lingered), lingered.split('\n')[0]?.slice(0, 90) ?? 'none');
  const m = packet.match(/~(\d+) tokens instead of ~(\d+)/);
  check('handoff: the packet is smaller than the page', !!m && Number(m[1]) < Number(m[2]), m ? `${m[1]} vs ${m[2]} tokens` : 'no token line');
  await shot(page, 'article-handoff');
  await Bun.write(join(shots, 'packet-example.md'), packet);
}

async function feedFlow(page: Page): Promise<void> {
  await searchThenOpen(page, 'agent context copy paste', 'feed.html');
  const line = await capsuleText(page);
  check('feed: the line counts posts for the intent', /agent context copy paste · \d+ of \d+/.test(line), line);
  const folded = await page.locator('[data-tacit-folded]').count();
  const relevant = await page.locator('[data-tacit-relevant]').count();
  check('feed: unrelated posts are folded', folded > 0, `${folded} folded`);
  check('feed: relevant posts are marked', relevant > 0, `${relevant} relevant`);
  await shot(page, 'feed');

  const before = await page.locator('[data-tacit-id]').count();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(2200);
  const after = await page.locator('[data-tacit-id]').count();
  check('feed: posts loaded by infinite scroll are read too', after > before, `${before} → ${after}`);

  const runsBefore = await page.locator('[data-tacit-fold-label]').count();
  await page.evaluate(() => document.querySelector<HTMLElement>('[data-tacit-folded]')?.click());
  await page.waitForTimeout(300);
  const runsForged = await page.locator('[data-tacit-fold-label]').count();
  check('feed: a click the page makes up does not open a fold', runsBefore > 0 && runsForged === runsBefore, `${runsBefore} → ${runsForged} folds`);
  const label = page.locator('[data-tacit-fold-label]').first();
  if (await label.count()) {
    await label.scrollIntoViewIfNeeded();
    await label.click({ position: { x: 30, y: 12 } });
    await page.waitForTimeout(300);
  }
  const runsAfter = await page.locator('[data-tacit-fold-label]').count();
  check('feed: clicking a fold shows those posts again', runsAfter < runsBefore, `${runsBefore} → ${runsAfter} folds`);
}

async function repoFlow(page: Page): Promise<void> {
  await searchThenOpen(page, 'install reflex', 'repo.html');
  const line = await capsuleText(page);
  check('repo: the line hands you the install command', /^Copy .*install/i.test(line), line);
  await shot(page, 'repo');
}

/** Every dashboard view renders from the real ledger, in both languages; the screenshots in docs come from here. */
async function dashboardFlow(page: Page): Promise<void> {
  const article = `${site}/article.html`;
  const views: [string, string][] = [
    ['now', '#/now'],
    ['library', '#/library'],
    ['page', `#/page?url=${encodeURIComponent(article)}`],
    ['trail', '#/trail'],
    ['learned', '#/learned'],
    ['connect', '#/connect'],
    ['privacy', '#/privacy'],
  ];
  const empty: string[] = [];
  for (const [name, hash] of views) {
    await page.goto(`${HARNESS_ORIGIN}/${hash}`);
    await page.waitForTimeout(900);
    const text = (await page.locator('#view').innerText()).trim();
    if (text.length < 40) empty.push(name);
    await maskPaths(page);
    await shot(page, `dashboard-${name}`);
  }
  check('dashboard: every view renders from the ledger', empty.length === 0, empty.length ? `empty: ${empty.join(', ')}` : `${views.length} views`);
  const library = await page.goto(`${HARNESS_ORIGIN}/#/library`).then(() => page.waitForTimeout(900)).then(() => page.locator('#view').innerText());
  check('dashboard: the library lists the pages you read', /context harness/i.test(library));
  await page.evaluate(() => localStorage.setItem('tacit.locale', 'zh-CN'));
  for (const [name, hash] of [views[1]!, views[2]!]) {
    await page.goto(`${HARNESS_ORIGIN}/${hash}`);
    await page.reload();
    await page.waitForTimeout(900);
    await shot(page, `dashboard-${name}-zh`);
  }
  const nav = await page.locator('#nav-links').innerText();
  check('dashboard: switches to Chinese', /[\u4e00-\u9fff]/.test(nav), nav.replace(/\s+/g, ' '));
  await page.evaluate(() => localStorage.removeItem('tacit.locale'));

  // Deleting a page in the dashboard reaches the extension's own copy of the trail.
  const serp = (await api<{ visit: { url: string } }[]>('/v1/trail?limit=50')).find((t) => t.visit.url.includes('search.html?q=decision'))!.visit.url;
  const status = await page.evaluate(
    (u) => fetch(`/v1/page?url=${encodeURIComponent(u)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${localStorage.getItem('tacit.token')}` } }).then((r) => r.status),
    serp,
  );
  const popup = await b.context.newPage();
  await popup.goto(`chrome-extension://${b.extensionId}/popup.html`);
  await popup.waitForTimeout(1500);
  await popup.close();
  const trail = await b.worker.evaluate(async () => ((await chrome.storage.local.get('tacit:trail'))['tacit:trail'] as { url: string }[]).map((v) => v.url));
  check('dashboard: a page deleted there is forgotten by the extension too', status === 200 && !trail.includes(serp) && trail.length > 0, `${trail.length} visits left`);
}

async function harnessChecks(page: Page): Promise<void> {
  await page.waitForTimeout(2500);
  const trail = await api<{ visit: { arrival: { kind: string; searchQuery?: string } } }[]>('/v1/trail?limit=50');
  check('harness: the trail reached the local ledger', trail.length >= 5, `${trail.length} visits`);
  check(
    'harness: arrivals from search are recorded',
    trail.some((t) => t.visit.arrival.kind === 'search' && t.visit.arrival.searchQuery === 'decision latency'),
  );
  const ledger = await api<{ kind: string; state: string }[]>('/v1/ledger?limit=100');
  const has = (kind: string, state: string) => ledger.some((e) => e.kind === kind && e.state === state);
  check('harness: the action ledger has the undone jump and the handoff', has('jump', 'undone') && has('handoff', 'executed'), ledger.map((e) => `${e.kind}:${e.state}`).join(' '));
  const hits = await api<{ title: string }[]>('/v1/search?q=latency');
  check('harness: past pages are searchable', hits.some((h) => /context harness/i.test(h.title)), hits.map((h) => h.title).join(' | '));
  const current = await api<{ packet: { markdown: string } | null }>('/v1/context/current');
  check('harness: agents can read the current context', !!current.packet?.markdown.startsWith('# Context'));

  await page.goto(`${HARNESS_ORIGIN}/`);
  await page.waitForTimeout(1500);
  await shot(page, 'ledger');
  await dashboardFlow(page);

  const popup = await b.context.newPage();
  await popup.setViewportSize({ width: 340, height: 460 });
  await popup.goto(`chrome-extension://${b.extensionId}/popup.html`);
  await popup.waitForTimeout(900);
  const status = await popup.locator('#harness').innerText();
  check('popup: shows the harness connection', status === 'Harness connected', status);
  await popup.screenshot({ path: join(shots, 'popup.png') });
  await popup.close();
}

async function mcpFlow(): Promise<void> {
  const env = Object.fromEntries(Object.entries({ ...process.env, TACIT_HOME: home }).filter((e): e is [string, string] => typeof e[1] === 'string'));
  const client = new Client({ name: 'tacit-e2e', version: '0.1.0' });
  await client.connect(new StdioClientTransport({ command: 'bun', args: [join(ROOT, 'daemon/mcp.ts')], env, stderr: 'ignore' }));
  try {
    const { tools } = await client.listTools();
    check('mcp: an agent sees the Tacit tools', tools.length === 5, tools.map((t) => t.name).join(', '));
    const textOf = (r: unknown) => ((r as { content: { type: string; text: string }[] }).content[0]?.text ?? '').trim();
    const context = textOf(await client.callTool({ name: 'tacit_current_context', arguments: {} }));
    check('mcp: tacit_current_context returns the open page', context.startsWith('# Context'), context.split('\n')[0] ?? '');
    const intent = textOf(await client.callTool({ name: 'tacit_intent', arguments: {} }));
    const found = textOf(await client.callTool({ name: 'tacit_search', arguments: { query: 'decision latency' } }));
    check('mcp: tacit_search finds what the user read', /context harness/i.test(found), found.split('\n').slice(0, 2).join(' '));
    await Bun.write(
      join(shots, 'agent-view.md'),
      `# What an agent sees over MCP\n\nCaptured by \`bun run e2e\` after the demo flows.\n\n## tacit_current_context\n\n${context}\n\n## tacit_intent\n\n${intent}\n\n## tacit_search("decision latency")\n\n${found}\n`,
    );
  } finally {
    await client.close();
  }
}

async function askFlow(): Promise<void> {
  const b = await launch({ headless: !headed });
  try {
    const page = await b.context.newPage();
    await page.goto(`${site}/article.html`);
    await capsuleText(page);
    const mode = await page.locator('tacit-capsule .tc').getAttribute('data-mode');
    check('ask: with no context the line stays quiet instead of guessing', mode === 'ask' || mode === 'quiet', `mode ${mode}`);
    await openSlip(page);
    await shot(page, 'ask');
    const choices = page.locator('tacit-capsule .choice');
    const offered = await choices.count();
    check('ask: section titles are offered as choices, one key each', offered > 0 && offered <= 3, `${offered} choices`);
    if (offered) {
      const name = (await choices.first().locator('.l').innerText()).trim();
      const before = await scrollY(page);
      await choices.first().click();
      await page.waitForTimeout(800);
      await closeSlip(page);
      const note = await toastText(page);
      check('ask: picking a section takes you there in one step', (await scrollY(page)) > before + 200 && note.startsWith('Jumped to') && note.includes(name), note);
      await shot(page, 'ask-picked');
      await page.waitForTimeout(4200);
      const after = await capsuleText(page);
      check('ask: then the line moves on, on what you said', after.includes('you said') && !after.includes(`Jump to ${name}`), after);
    }
  } finally {
    await b.close();
  }
}

/** What the extension kept of the last visit to `url`, and every action it recorded, from its own storage. */
async function recorded(b: TacitBrowser, url: string) {
  // The trail is written 300 ms after it changes.
  await new Promise((r) => setTimeout(r, 600));
  return b.worker.evaluate(async (url) => {
    const s = await chrome.storage.local.get(['tacit:trail', 'tacit:ledger']);
    type Kept = { url: string; statedIntent?: { text: string }; selections: unknown[]; copies: unknown[]; arrival: Record<string, unknown> };
    const v = ((s['tacit:trail'] ?? []) as Kept[]).filter((x) => x.url === url).at(-1);
    const actions = ((s['tacit:ledger'] ?? []) as { kind: string; state: string }[]).map((e) => `${e.kind}:${e.state}`);
    return { stated: v?.statedIntent?.text ?? null, selections: v?.selections.length ?? 0, copies: v?.copies.length ?? 0, arrival: v?.arrival ?? null, actions };
  }, url);
}

/** The page's own scripts cannot act for the user: keys, clicks, selections and copies they make up change nothing. */
async function forgedFlow(): Promise<void> {
  const b = await launch({ headless: !headed });
  try {
    const page = await b.context.newPage();
    // No context yet, so Tacit asks: ⌥1–3 would state a goal, ⌥⇧C would copy the packet.
    await page.goto(`${site}/article.html`);
    await capsuleText(page);
    await page.evaluate(() => navigator.clipboard.writeText('untouched'));
    await page.evaluate(() => {
      const paras = [...document.querySelectorAll('p')].filter((p) => (p.textContent ?? '').length > 60);
      const select = (i: number) => getSelection()!.selectAllChildren(paras[i]!);
      const alt = (code: string, shiftKey = false) => document.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, altKey: true, shiftKey, bubbles: true }));
      select(0);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      select(1);
      document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowDown', shiftKey: true, bubbles: true }));
      select(2);
      document.dispatchEvent(new ClipboardEvent('copy', { bubbles: true }));
      for (const code of ['Digit1', 'Digit2', 'Digit3']) alt(code);
      alt('KeyC', true);
      getSelection()!.removeAllRanges();
      // The test build leaves the slip open, so here the page can reach its buttons; a click it makes up still does nothing.
      const slip = document.querySelector('tacit-capsule')!.shadowRoot!;
      slip.querySelector<HTMLElement>('[data-choice]')?.click();
      slip.querySelector<HTMLElement>('[data-act="handoff"]')?.click();
    });
    await page.waitForTimeout(900);
    const forged = await recorded(b, page.url());
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    const actions = forged.actions.join(' ') || 'no actions';
    check('forged: a page cannot state a goal for you, with ⌥1–3 or the slip’s choices', forged.stated === null && !actions.includes('intent:'), `${forged.stated ?? 'no goal'} · ${actions}`);
    check('forged: a page cannot copy the packet, with ⌥⇧C or the slip’s button', clipboard === 'untouched' && !actions.includes('handoff:'), clipboard.split('\n')[0]!.slice(0, 40));
    check('forged: selections and copies a page makes up are not recorded', forged.selections === 0 && forged.copies === 0, `${forged.selections} selections, ${forged.copies} copies`);

    // The user's own input still counts: ⌥1 picks a goal, a drag selects, ⌘C or Ctrl+C copies.
    await page.keyboard.press('Alt+Digit1');
    await page.waitForTimeout(900);
    const para = page.locator('p', { hasText: 'Every day I watch' });
    await para.scrollIntoViewIfNeeded();
    const box = (await para.boundingBox())!;
    await page.mouse.move(box.x + 4, box.y + 4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 8, box.y + box.height - 4, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.press('ControlOrMeta+KeyC');
    await page.waitForTimeout(900);
    const real = await recorded(b, page.url());
    check('forged: the user’s own ⌥1, selection and copy still count', real.stated !== null && real.selections > 0 && real.copies > 0, `${real.stated} · ${real.selections} selections, ${real.copies} copies`);
  } finally {
    await b.close();
  }
}

/** A page that turns the clipboard off gets nothing from it: the packet is never put in its DOM to be copied there. */
async function blockedClipboardFlow(): Promise<void> {
  const b = await launch({ headless: !headed });
  try {
    const page = await b.context.newPage();
    // Any site can switch the clipboard API off for itself, as this repository page now does.
    await page.route('**/repo.html*', async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, headers: { ...res.headers(), 'permissions-policy': 'clipboard-write=()' } });
    });
    await searchThenOpen(page, 'install reflex', 'repo.html');
    const line = await capsuleText(page);
    // What the page's own script would see: every textarea anyone adds to its DOM.
    await page.evaluate(() => {
      const w = window as unknown as { seen: string[] };
      w.seen = [];
      new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach((n) => n.nodeName === 'TEXTAREA' && w.seen.push((n as HTMLTextAreaElement).value)))).observe(document.documentElement, { childList: true, subtree: true });
    });
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen.splice(0));
    await page.keyboard.press('Alt+Shift+KeyC');
    await page.waitForTimeout(700);
    const note = await toastText(page);
    const packet = await seen();
    check('blocked clipboard: ⌥⇧C says the copy failed, and the packet never enters the page', note.startsWith('Clipboard blocked here') && packet.length === 0, `${note} · ${packet.length} textareas`);
    await page.keyboard.press('Alt+Enter');
    await page.waitForTimeout(700);
    const command = await seen();
    check('blocked clipboard: copying a command from the page still falls back', /^Copy .*install/i.test(line) && command.some((t) => t.includes('npm install')), `${line} · ${command.join(' | ')}`);
  } finally {
    await b.close();
  }
}

/** Leaving a never-read page: the next page keeps neither its address nor the search run there. */
async function skippedReferrerFlow(): Promise<void> {
  const b = await launch({ headless: !headed });
  try {
    await b.worker.evaluate(async () => {
      const key = 'tacit:settings';
      const s = ((await chrome.storage.local.get(key))[key] ?? {}) as { excludedDomains?: string[] };
      await chrome.storage.local.set({ [key]: { ...s, excludedDomains: [...(s.excludedDomains ?? []), '127.0.0.1/search.html'] } });
    });
    const page = await b.context.newPage();
    await page.goto(`${site}/search.html?q=decision+latency`);
    await page.waitForTimeout(1200);
    const readThere = await page.locator('tacit-capsule').count();
    await page.locator('a[href*="article.html"]:not([href*="#"])').first().click();
    await page.waitForURL(/article\.html/);
    await capsuleText(page);
    const referrer = await page.evaluate(() => document.referrer);
    const { arrival } = await recorded(b, page.url());
    check(
      'skipped site: the next page keeps neither its address nor its search',
      readThere === 0 && referrer.includes('q=decision') && !!arrival && !arrival.fromUrl && !arrival.searchQuery && !arrival.viaLabel,
      JSON.stringify(arrival),
    );
  } finally {
    await b.close();
  }
}

/** As it ships, the slip is closed to the page, and the keys still work. Tests cannot look inside, so only this. */
async function releaseFlow(): Promise<void> {
  const b = await launch({ headless: !headed, release: true });
  try {
    const page = await b.context.newPage();
    await page.goto(`${site}/article.html`);
    const host = page.locator('tacit-capsule');
    await host.waitFor({ state: 'attached', timeout: 8000 });
    await page.waitForTimeout(400);
    check('release build: the page cannot see inside the slip', !(await host.evaluate((el) => el.shadowRoot !== null)));
    await page.keyboard.press('Alt+Shift+KeyC');
    await page.waitForTimeout(700);
    const packet = await page.evaluate(() => navigator.clipboard.readText());
    check('release build: ⌥⇧C still copies the packet', packet.startsWith('# Context: '), packet.split('\n')[0] ?? '');
  } finally {
    await b.close();
  }
}

/** Reading with the pointer is off until the user turns it on; then a passage the pointer rests on becomes context. */
async function pointerFlow(): Promise<void> {
  const b = await launch({ headless: !headed });
  try {
    const popup = await b.context.newPage();
    await popup.goto(`chrome-extension://${b.extensionId}/popup.html`);
    await popup.waitForTimeout(500);
    await popup.locator('#pointer').check();
    await popup.locator('#dwell').fill('600');
    await popup.waitForTimeout(300);
    const saved = await b.worker.evaluate(async () => (await chrome.storage.local.get('tacit:settings'))['tacit:settings'] as { readWithPointer?: boolean; pointerDwellMs?: number } | undefined);
    check('popup: pointer reading and its threshold are saved', saved?.readWithPointer === true && saved?.pointerDwellMs === 600, JSON.stringify({ on: saved?.readWithPointer, ms: saved?.pointerDwellMs }));
    await popup.close();

    const page = await b.context.newPage();
    await searchThenOpen(page, 'decision latency', 'article.html');
    await capsuleText(page);
    // A pointer the page makes up, resting on a passage for longer than the threshold, reads nothing.
    const decoy = page.locator('h2:has-text("System One decisions") ~ p').first();
    const decoyText = (await decoy.innerText()).slice(0, 40);
    await decoy.evaluate(async (el) => {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < 15; i++) {
        el.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + 40, clientY: r.top + 10, bubbles: true }));
        await new Promise((ok) => setTimeout(ok, 100));
      }
    });
    await page.keyboard.press('Alt+Shift+KeyC');
    await page.waitForTimeout(500);
    const madeUp = await page.evaluate(() => navigator.clipboard.readText());
    check('pointer: a pointer the page makes up reads nothing', madeUp.startsWith('# Context: ') && !madeUp.split('\n').some((l) => l.startsWith('- read closely') && l.includes(decoyText)), decoyText);
    const para = page.locator('h2:has-text("The context ledger") ~ p').first();
    await para.scrollIntoViewIfNeeded();
    const box = (await para.boundingBox())!;
    for (let i = 0; i < 14; i++) {
      await page.mouse.move(box.x + 40 + i * 18, box.y + 10 + (i % 3) * 4, { steps: 3 });
      await page.waitForTimeout(160);
    }
    await page.waitForTimeout(900);
    await page.mouse.move(20, 20);
    await page.keyboard.press('Alt+Shift+KeyC');
    await page.waitForTimeout(500);
    const md = await page.evaluate(() => navigator.clipboard.readText());
    const passage = (await para.innerText()).slice(0, 40);
    check('pointer: the passage the pointer rested on is in the packet', md.split('\n').some((l) => l.startsWith('- read closely') && l.includes(passage)), passage);
  } finally {
    await b.close();
  }
}

/** Tacit follows the browser's language: a Chinese browser gets Chinese, from the line to the popup. */
async function chineseFlow(): Promise<void> {
  const b = await launch({ headless: !headed, lang: 'zh-CN' });
  try {
    const page = await b.context.newPage();
    await searchThenOpen(page, '上下文 agent 复制粘贴', 'feed.html');
    const line = await capsuleText(page);
    check('zh-CN: a Chinese browser gets a Chinese line', /条里有/.test(line) && line.includes('来自你的搜索'), line);
    await openSlip(page);
    await shot(page, 'feed-zh');
    const popup = await b.context.newPage();
    await popup.setViewportSize({ width: 340, height: 560 });
    await popup.goto(`chrome-extension://${b.extensionId}/popup.html`);
    await popup.waitForTimeout(900);
    const status = await popup.locator('#harness').innerText();
    check('zh-CN: the popup speaks Chinese', /[\u4e00-\u9fff]/.test(status), status);
    await popup.screenshot({ path: join(shots, 'popup-zh.png') });
  } finally {
    await b.close();
  }
}

async function darkFlow(): Promise<void> {
  const b = await launch({ headless: !headed, colorScheme: 'dark' });
  try {
    const page = await b.context.newPage();
    await searchThenOpen(page, 'decision latency', 'article.html');
    await capsuleText(page);
    await openSlip(page);
    await shot(page, 'article-dark');
  } finally {
    await b.close();
  }
}

async function liveFlow(): Promise<void> {
  const b = await launch({ headless: !headed });
  try {
    const page = await b.context.newPage();
    await page.goto('https://en.wikipedia.org/w/index.php?search=human+computer+interaction+history');
    await page.waitForLoadState('domcontentloaded');
    const line = await capsuleText(page, 15000);
    check('live: Tacit runs on a real site', line.length > 0, line);
    await shot(page, 'live-wikipedia');
  } finally {
    await b.close();
  }
}

let failed = false;
const b = await launch({ headless: !headed });
const errors: string[] = [];
b.worker.on('console', (m) => m.type() === 'error' && !m.text().includes('ERR_CONNECTION_REFUSED') && errors.push(`[worker] ${m.text()}`));
try {
  const paired = await pairWith(b, harness.token);
  check('pairing: the extension and the dashboard pair through the pairing page', paired.startsWith('This browser is paired'), paired);
  const stranger = await fetch(`${HARNESS_ORIGIN}/v1/trail`).then((r) => r.status);
  check('pairing: without the token the ledger stays closed', stranger === 401, `${stranger}`);
  const page = await b.context.newPage();
  page.on('pageerror', (e) => errors.push(`[page] ${e.message}`));
  await searchFlow(page);
  await articleFlow(page);
  await feedFlow(page);
  await repoFlow(page);
  await harnessChecks(page);
  await mcpFlow();
  await askFlow();
  await forgedFlow();
  await blockedClipboardFlow();
  await skippedReferrerFlow();
  await releaseFlow();
  await pointerFlow();
  await chineseFlow();
  await darkFlow();
  if (live) await liveFlow();
  check('no errors in the page or the service worker', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (err) {
  failed = true;
  console.error(err);
} finally {
  await b.close();
  await harness.stop();
  await demo.stop();
  rmSync(home, { recursive: true, force: true });
}

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed${bad.length ? `; failing: ${bad.map((r) => r.name).join('; ')}` : ''}`);
process.exit(failed || bad.length ? 1 : 0);
