# Security

Tacit reads the pages you visit and keeps a ledger of them, so security bugs matter more here than in most extensions.

## Reporting a vulnerability

Report it privately: open **Security → Report a vulnerability** on this repository. Please do not open a public issue. You will hear back within a few days.

## What counts

- Anything that lets a web page, a remote host or an unrelated program read or write the ledger, the harness API or the MCP server.
- Ways around the harness's token, its Host and Origin checks, its CORS policy, or the ledger UI's content security policy.
- Page content leaving the machine with no model key set or with decisions kept local, or more than the documented decision fields reaching a provider.
- A model key, or the harness's token, written anywhere but `~/.tacit`, or shown in a log, a service file or the dashboard.
- The extension reading a site on its skip list, or any site while paused.
- A web page acting for you through Tacit (pressing its keys or buttons, stating a goal, copying the packet), or reading what the slip shows or what Tacit copies.

## How Tacit is built to resist

- The harness listens on 127.0.0.1 only and rejects every `Host` other than `127.0.0.1:<port>` or `localhost:<port>`, which blocks DNS rebinding.
- Every API call but the health check needs the harness's token, 32 random bytes in `~/.tacit/token` (0600), as `Authorization: Bearer`. The health check carries no data.
- A client never sends the token to whatever answers on the port: it first sends a random challenge, and sends the token only if the answer is the HMAC-SHA256 of that challenge under the token. A program that took the port while the harness was down learns nothing.
- `bun run pair` hands the token to the browser in the fragment of a local page's address, which browsers never send to a server; the page removes it from the address bar at once. The extension keeps it in its storage, the dashboard in its own origin's.
- Requests carrying an `Origin` other than a browser extension or the harness itself are refused with 403. CORS is reflected only for `chrome-extension://` origins, never `*`.
- Request bodies are capped at 2 MB and validated against the protocol before anything is stored.
- The ledger lives in `~/.tacit` (or `$TACIT_HOME`) as SQLite: 0600 files in a 0700 folder.
- The ledger UI uses a per-request nonce CSP, renders page-derived text as text, and links only `http(s)` URLs.
- The MCP server is read-only and speaks over stdio. It never opens a port.
- Model keys live in `~/.tacit/keys.json` (0600) or the environment. `bun run keys` reads them without echo and shows only a hint (`sk-or-…439f`). The background service's launchd or systemd file never holds a key, nor a proxy address with a password in it.
- A `models.json` that cannot be used leaves only the code engine, on this machine: a typo cannot send decisions somewhere the user said they should not go. `TACIT_PRIVACY=local` can keep decisions local and never send them out.
- On a page, the extension acts only on your own input. Its keys (⌥↵, ⌥1–3, ⌥⇧C, ⌥⇧F, ⌥⇧Z), the slip's buttons, the folds, the selections and copies it records, and the pointer it reads with count only when the browser marks the event as the user's (`isTrusted`); the same events dispatched by the page's script do nothing.
- The slip sits in a closed shadow root: the page's scripts can neither read it nor reach its buttons. ⌥⇧C copies through the Clipboard API only. Where the page has turned the clipboard off, the copy fails and the line says so; the packet never passes through the page's DOM.
- Coming from a site on the skip list, or a paused one, the next page's record keeps nothing of it: not its address or title, nor the search run there or the link text.

## Known limitations

- Any program running as your user can read `~/.tacit`, the token and the keys included, as with every local app.
- Between a client's challenge and its next request there is a moment in which another program could take the port, if the harness stopped in exactly that moment. The window is milliseconds and needs the harness to stop; binding the token to each connection would close it.
- Any Chrome extension passes the Origin check; without the token it gets nothing but the health check.
- Selections and copies are page content, never your words. A page can change what is selected under a real mouse-up, or what a real copy puts on the clipboard, and Tacit records what it sees. Treat them, and whatever a packet or a brief quotes from them, as text from the page. Only a goal you pick in the slip counts as stated.
- The closed shadow root keeps out the page's scripts, not the page's process. The slip still shows on the page what you are after, which can come from a search on another site, and a compromised renderer could read it, along with what the content script holds: your last five visits and the addresses of recent ones.

## Advisories

### A web page could act for you and read the context packet

Affected: v0.1.0 to v0.2.0, and `main` before the fix. Fixed in [v0.3.0](https://github.com/wujiajunhahah/tacit/releases/tag/v0.3.0).

- Tacit's keys, the slip's buttons and folds, the selection and copy tracking, and reading with the pointer did not check that the input was yours. A page's script could dispatch ⌥1 to state one of the page's own headings as your goal. For 45 minutes Tacit then gave it to your agents as what you were after, in the brief that `tacit brief` and the prompt hooks hand them as "they said so", with no click from you. It could dispatch ⌥⇧C to copy the context packet, which carries the titles, addresses and searches of your last five visits on other sites, and read it from the slip's open shadow root or, where the page had turned the Clipboard API off, from the textarea Tacit briefly put in the page to copy it. It could also make up the selections and copies Tacit records and, with "Read with the pointer" on, the passages you read closely.
- Following a link out of a site on the skip list, or a paused one, the next page could record that site's address, as the browser gave it in the referrer, and the search in it, as where you came from.

Update the extension. Records written before the fix are not rewritten: delete a page in the dashboard to remove it, and what it recorded, everywhere.

## Supported versions

Tacit is pre-1.0: fixes land on the latest release only.
