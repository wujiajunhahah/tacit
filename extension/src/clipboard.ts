/**
 * Copies from the content script. When the clipboard refuses, the fallback puts the text in a textarea in the page's
 * own DOM for a moment, where the page's scripts can read it, and a page can refuse the clipboard on purpose. That is
 * fine for the page's own text, such as a command on it; the packet, which carries other sites, passes
 * `{ fallback: false }` and fails instead.
 */
export async function copyText(text: string, opts: { fallback?: boolean } = {}): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (opts.fallback === false) return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-9999px;left:0;opacity:0;pointer-events:none';
    document.documentElement.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}
