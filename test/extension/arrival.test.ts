import { describe, expect, test } from 'bun:test';
import { cleanTitle } from '../../core';
import { computeArrival } from '../../extension/src/background';
import { DEFAULT_SETTINGS, isSkipped } from '../../extension/src/settings';
import { NOW, visit } from '../core/fixtures';

const search = visit({ url: 'https://www.google.com/search?q=decision+latency', title: 'decision latency - Google Search' });
const article = 'https://example.com/context';

describe('computeArrival', () => {
  test('a result clicked on a search page is a search arrival', () => {
    const a = computeArrival({
      url: article,
      referrer: '',
      nav: { url: article, transition: 'link', qualifiers: [], at: NOW - 500 },
      prev: search,
      click: { label: 'Context is the new interface', href: article, at: NOW - 900 },
      newTab: false,
      now: NOW,
    });
    expect(a).toMatchObject({ kind: 'search', searchQuery: 'decision latency', viaLabel: 'Context is the new interface', fromTitle: search.title });
  });

  test('typing an address ignores whatever the tab showed before', () => {
    const a = computeArrival({ url: article, referrer: '', nav: { url: article, transition: 'typed', qualifiers: ['from_address_bar'], at: NOW }, prev: search, newTab: false, now: NOW });
    expect(a).toEqual({ kind: 'typed' });
  });

  test('back and forward are recognised', () => {
    const a = computeArrival({ url: article, referrer: '', nav: { url: article, transition: 'link', qualifiers: ['forward_back'], at: NOW }, prev: search, newTab: false, now: NOW });
    expect(a.kind).toBe('back_forward');
  });

  test('following a Tacit suggestion is marked as such', () => {
    const a = computeArrival({
      url: article,
      referrer: '',
      nav: { url: article, transition: 'link', qualifiers: [], at: NOW },
      prev: visit({ url: 'https://example.com/a', title: 'A' }),
      click: { label: 'Open', href: article, at: NOW, viaTacit: true },
      newTab: false,
      now: NOW,
    });
    expect(a.kind).toBe('tacit');
  });

  test('a search that redirects straight to a result still counts as a search', () => {
    const a = computeArrival({
      url: 'https://en.wikipedia.org/wiki/Human%E2%80%93computer_interaction',
      referrer: '',
      nav: { url: 'https://en.wikipedia.org/wiki/Human%E2%80%93computer_interaction', transition: 'form_submit', qualifiers: ['server_redirect'], at: NOW },
      requested: { url: 'https://en.wikipedia.org/w/index.php?search=human+computer+interaction', at: NOW - 300 },
      newTab: false,
      now: NOW,
    });
    expect(a).toMatchObject({ kind: 'search', searchQuery: 'human computer interaction' });
  });

  test('a new tab opened from a plain page is a new-tab arrival', () => {
    const a = computeArrival({ url: article, referrer: '', prev: visit({ url: 'https://news.example.com/', title: 'News' }), newTab: true, now: NOW });
    expect(a).toMatchObject({ kind: 'new_tab', fromTitle: 'News' });
  });

  test('a stale click label is not attached to an unrelated page', () => {
    const a = computeArrival({
      url: article,
      referrer: '',
      nav: { url: article, transition: 'link', qualifiers: [], at: NOW },
      prev: visit({ url: 'https://example.com/a', title: 'A' }),
      click: { label: 'Elsewhere', href: 'https://other.example/', at: NOW - 60_000 },
      newTab: false,
      now: NOW,
    });
    expect(a).toMatchObject({ kind: 'link', viaLabel: undefined });
  });
});

describe('a way in from a skipped site', () => {
  const settings = { ...DEFAULT_SETTINGS, excludedDomains: [...DEFAULT_SETTINGS.excludedDomains, 'example.com/private'], pausedDomains: ['paused.example'] };
  const skipped = (url: string) => isSkipped(url, settings);
  const link = { url: article, transition: 'link', qualifiers: [], at: NOW };

  test('a same-site referrer on a never-read path leaves no address, search or link text', () => {
    const a = computeArrival({
      url: article,
      referrer: 'https://example.com/private/search?q=salary+negotiation',
      nav: link,
      click: { label: 'Offer letter', href: article, at: NOW - 500 },
      newTab: false,
      now: NOW,
      skipped,
    });
    expect(a).toEqual({ kind: 'unknown' });
    // The same referrer on a site that is read still counts.
    const read = computeArrival({ url: article, referrer: 'https://example.com/search?q=salary+negotiation', nav: link, newTab: false, now: NOW, skipped });
    expect(read).toMatchObject({ kind: 'search', searchQuery: 'salary negotiation' });
  });

  test('a page on a site paused since it was read is no way in either, in this tab or from the tab that opened it', () => {
    const prev = visit({ url: 'https://paused.example/search?q=salary+negotiation', title: 'Salary negotiation', arrival: { kind: 'typed' } });
    const click = { label: 'Offer letter', href: article, at: NOW - 500 };
    const here = computeArrival({ url: article, referrer: prev.url, nav: link, prev, click, newTab: false, now: NOW, skipped });
    const opened = computeArrival({ url: article, referrer: '', prev, click, newTab: true, now: NOW, skipped });
    expect(here).toEqual({ kind: 'unknown' });
    expect(opened).toEqual({ kind: 'new_tab' });
  });

  test('back and forward to a page after a skipped one names nothing', () => {
    const prev = visit({ url: 'https://mail.google.com/mail/u/0/#inbox', title: 'Inbox (3)' });
    const a = computeArrival({ url: article, referrer: '', nav: { ...link, qualifiers: ['forward_back'] }, prev, newTab: false, now: NOW, skipped });
    expect(a).toEqual({ kind: 'back_forward' });
  });

  test('a search on a skipped site that redirects to the result is not kept', () => {
    const a = computeArrival({
      url: article,
      referrer: '',
      nav: { url: article, transition: 'typed', qualifiers: ['from_address_bar', 'server_redirect'], at: NOW },
      requested: { url: 'https://paused.example/?q=salary+negotiation', at: NOW - 300 },
      newTab: false,
      now: NOW,
      skipped,
    });
    expect(a).toEqual({ kind: 'typed' });
  });

  test('a search run on a skipped site is not carried to the next page of the same site', () => {
    const prev = visit({ url: 'https://example.com/a', title: 'A', arrival: { kind: 'search', fromUrl: 'https://paused.example/?q=salary+negotiation', searchQuery: 'salary negotiation' } });
    const a = computeArrival({ url: article, referrer: prev.url, nav: link, prev, newTab: false, now: NOW, skipped });
    expect(a).toMatchObject({ kind: 'link', fromUrl: prev.url, fromTitle: 'A' });
    expect(a.searchQuery).toBeUndefined();
  });
});

describe('isSkipped', () => {
  const settings = { ...DEFAULT_SETTINGS, pausedDomains: ['news.example'] };

  test('never-read sites and paths, and sites paused on their own', () => {
    expect(isSkipped('https://mail.google.com/mail/u/0/', settings)).toBe(true);
    expect(isSkipped('https://x.com/messages/123?q=hi', settings)).toBe(true);
    expect(isSkipped('https://www.news.example/today', settings)).toBe(true);
    expect(isSkipped('https://x.com/home', settings)).toBe(false);
    expect(isSkipped('https://example.com/', settings)).toBe(false);
  });

  test('pausing everything does not make every address a skipped one, and a non-address is not', () => {
    expect(isSkipped('https://example.com/', { ...settings, paused: true })).toBe(false);
    expect(isSkipped('not a url', settings)).toBe(false);
  });
});

describe('cleanTitle', () => {
  test('drops a short site suffix', () => {
    expect(cleanTitle('Human–computer interaction - Wikipedia')).toBe('Human–computer interaction');
    expect(cleanTitle('Notes on a context harness · Field Notes')).toBe('Notes on a context harness');
  });

  test('leaves titles without a suffix alone', () => {
    expect(cleanTitle('Latency: why 400 ms matters')).toBe('Latency: why 400 ms matters');
    expect(cleanTitle('Context - the new interface')).toBe('Context - the new interface');
  });
});
