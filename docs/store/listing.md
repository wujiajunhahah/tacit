# Chrome Web Store listing

Text for the **Store listing** tab of the developer dashboard, plus the single-purpose statement from the **Privacy practices** tab. Permission justifications and data disclosures are in [permissions.md](permissions.md); images are next to this file.

## Name

```text
Tacit — context harness
```

Taken from `name` in `extension/_locales/en/messages.json` (23 of 75 characters); the 简体中文 listing shows `Tacit — 上下文 harness` from `_locales/zh_CN`. The dashboard does not let you edit it; change the messages and upload again.

## Summary

```text
Reads the page and how you got here, predicts what you need next, and hands the context to your AI agent. Local by default.
```

Taken from `description` in `extension/_locales/en/messages.json` (123 of 132 characters); the 简体中文 summary is the one in `_locales/zh_CN`. It also shows on `chrome://extensions`.

## Category

**Developer Tools.** The agent half (the harness, the `tacit` command, the MCP server) needs Bun and a coding agent such as Claude Code, Codex or Cursor, so the people who get the most out of Tacit are developers. If you want to reach people who only use the line and the ⌥⇧C packet, **Workflow & Planning** is the other honest fit.

## Language

English and 简体中文. The package ships `_locales/en` and `_locales/zh_CN` (with `default_locale: en`), so the dashboard offers both: paste the Chinese description below into the 简体中文 listing. The extension itself follows the browser's language.

## Single purpose

For the **Single purpose** field on the Privacy practices tab:

```text
Tacit makes the page you are reading, and how you got to it, available as context: on the page, as one line that points to the part you came for, and to your AI agent, as a copy-ready packet and through a harness program you run on your own computer. Everything Tacit does serves that purpose: it reads the page and the path that led there, infers what you are after, suggests the next step (jump to a passage, copy a command, open a link, fold unrelated posts) and hands the context to your agent. It has no ads, no accounts and no features unrelated to this.
```

## Detailed description (English)

```text
Your agent should already know what you're looking at.

Tacit reads the page you're on and how you got there, and hands that context to your AI agent. No more select-all, copy, paste.

WHAT TACIT READS, AND WHERE IT GOES
• The page: its title and address, its headings, paragraphs, lists, code blocks and quotes, and its links and buttons (their text, address and the sentence around them). On X, the posts in the timeline.
• How you got there: the search you ran, the link you clicked, the tab it came from.
• What you do there: how long the page is in front of you, how far you scroll, the text you select or copy, the links, buttons and posts you click, and the passages you read closely (with your pointer too, if you turn that on).

All of it goes to one place: the Tacit harness, an open-source program you run on your own computer at 127.0.0.1. The extension sends nothing to the developer or to any other server. No analytics, no telemetry, no ads. By default Tacit never reads Gmail, Google Account pages, PayPal, 1Password, Bitwarden or LastPass, or your X messages and chats, and it never reads a page that asks for a password. Pause Tacit everywhere or on one site from the toolbar popup, and add any site or path to the never-read list. Delete a page, or everything, from the dashboard, and the extension forgets it too.

ON THE PAGE
• One quiet line at the bottom of the page says what's next, and why ("from your search"): jump to the passage that answers you, copy the command you came for, open the link that matters.
• Jumps, copies and links run only when you press a key or click, and only your own keys and clicks count: a page's scripts can't press them for you. Alt+Enter runs the top suggestion, Alt+1 to Alt+3 a specific one, Alt+Shift+F focuses on what matches, Alt+Shift+Z undoes. (Alt is ⌥ on a Mac.)
• Alt+Shift+C copies a compact Markdown packet for your agent, in the order your thinking went: what you're after, the pages that led here, what you did on this one, and the page read for its kind (a results page as its results, a feed as the posts about your goal, a long page as the passages that answer you and its outline). A few hundred tokens instead of the whole page.
• On X timelines, posts that don't match what you came for fold into one line, and Tacit remembers every post you scroll past even as X recycles them. One click brings them back.
• When Tacit isn't sure what you're after, it asks with three choices instead of guessing; Alt+1 to Alt+3 picks one.
• Undo is feedback: Tacit raises its bar where you undo and stops folding where you keep unfolding. Nothing to tune.
• In English and 简体中文, following your browser.

FOR YOUR AGENT
Run the harness (it needs Bun), and bun run setup connects the coding agents it finds: Claude Code, Codex, Gemini CLI, OpenCode, Cursor and OpenClaw, or any MCP client by hand. A prompt hook adds a short note about your screen only when a prompt builds on it. The tacit command and five read-only MCP tools give the agent the page you're on, what you're trying to do, your recent trail, full-text search over what you've read, and the text of any of those pages. The harness also serves a local dashboard: your context library, with every page you read, what you read closely and how you got there. The ledger is a SQLite file in ~/.tacit that only your user account can read.
How to use it, and the one line to paste to your coding agent so it sets everything up: https://github.com/wujiajunhahah/tacit/blob/main/GUIDE.md

The extension also works alone: the line, the jumps and the Alt+Shift+C packet need no harness.

OPTIONAL: A DECISION MODEL
Give the harness your own key for OpenRouter, TypeSafe or DeepSeek, or name a model server, and it asks a decision model, such as TypeSafe's Jev, which suggestion fits. Each request carries your inferred intent, up to three pieces of evidence behind it, the page's title and address, and the candidates being judged: the labels and short snippets of the page's best next steps, or up to 40 posts from a timeline. With a prompt hook, it may also ask whether a prompt builds on your screen, sending the start of the prompt with the page's title and address. Set TACIT_PRIVACY=local and only a model on your own computer is asked. Without a key or a server you name, Tacit sends nothing off your computer.

Open source under the MIT license.
Privacy policy: https://github.com/wujiajunhahah/tacit/blob/main/PRIVACY.md
```

## Detailed description (简体中文)

```text
你的 agent，本该知道你正在看什么。

Tacit 读取你正在看的页面，以及你是怎么来到这里的，再把这份上下文交给你的 AI agent。不用再全选、复制、粘贴。

TACIT 读什么，送去哪里
• 页面本身：标题和网址，正文里的标题、段落、列表、代码块和引用，以及页面上的链接和按钮（文字、网址和它们所在的那句话）。在 X 上，是时间线里的帖子。
• 你怎么来的：你搜了什么，点了哪个链接，从哪个标签页打开。
• 你在页面上做了什么：页面在你眼前停留多久，滚动到哪里，你选中或复制的文字，你点的链接、按钮和帖子，以及你细读过的段落（如果你打开了，也包括鼠标停留的段落）。

这些只去一个地方：Tacit harness，一个开源程序，运行在你自己的电脑上（127.0.0.1）。扩展不会把任何东西发给开发者或其他服务器。没有统计，没有遥测，没有广告。Gmail、Google 账户页面、PayPal、1Password、Bitwarden、LastPass，以及你的 X 私信，默认不读；要求输入密码的页面一律不读。你可以在工具栏弹出面板里全局暂停，或只在当前网站暂停，也可以把任何网站或路径加入“永不读取”列表。在面板里删掉一页或全部，扩展也会一起忘掉。

在页面上
• 页面底部一行安静的字，告诉你下一步是什么，以及为什么（“来自你的搜索”）：跳到回答你问题的那一段，复制你要找的命令，打开真正相关的链接。
• 跳转、复制和打开链接，都要等你按键或点击才会执行，而且只认你自己的按键和点击，页面上的脚本没法替你按。Alt+Enter 执行第一条建议，Alt+1 到 Alt+3 执行指定的一条，Alt+Shift+F 专注于相关内容，Alt+Shift+Z 撤销。（Mac 上 Alt 即 ⌥。）
• Alt+Shift+C 为你的 agent 复制一份精简的 Markdown 上下文包，顺着你的思路排：你想做什么、你是从哪些页面一路过来的、你在这一页做了什么，再按页面类型读这一页（搜索结果页列出结果，信息流挑出和你目标相关的帖子，长文给出回答你问题的段落和大纲）。几百个 token，而不是整个页面。
• 在 X 的时间线上，和你来意无关的帖子会折叠成一行；即使 X 回收了滚出屏幕的帖子，Tacit 也会记住你划过的每一条。点一下就回来。
• 拿不准你想要什么时，它会给出三个选项来问你，而不是瞎猜；按 Alt+1 到 Alt+3 直接选。
• 撤销就是反馈：你撤销得多的地方它更谨慎，你总是展开的网站它不再折叠。不用调任何东西。
• 支持英文和简体中文，跟随浏览器语言。

给你的 AGENT
运行 harness（需要 Bun），bun run setup 会接上它找到的编程 agent：Claude Code、Codex、Gemini CLI、OpenCode、Cursor 和 OpenClaw，其他 MCP 客户端也可以手动接。prompt hook 只在你的提问用得上屏幕内容时，才在前面加一小段说明。tacit 命令和五个只读 MCP 工具让 agent 读到：你正在看的页面、你想做的事、你最近的浏览轨迹、对你读过内容的全文搜索，以及其中任意页面的全文。harness 还提供一个本地面板：你的上下文资料库，有你读过的每一页、细读过的段落和来路。账本是 ~/.tacit 里的一个 SQLite 文件，只有你自己的系统账户能读。
使用指南，以及粘贴给编程 agent 就能自动装好的那一句话：https://github.com/wujiajunhahah/tacit/blob/main/GUIDE.zh-CN.md

扩展也可以单独使用：那一行字、跳转和 Alt+Shift+C 的 context 包都不需要 harness。

可选：判断模型
给 harness 一个你自己的 OpenRouter、TypeSafe 或 DeepSeek 的 key，或者指定一个模型服务器，它就会请判断模型（比如 TypeSafe 的 Jev）来选哪条建议最合适。每次请求包含：推断出的意图，支撑它的最多三条证据，页面标题和网址，以及正在被判断的候选项（页面上最可能的下一步的文字和简短片段，或时间线上最多 40 条帖子）。装了 prompt hook 时，它还可能问一句你的提问是否用得上屏幕内容，发送提问的开头和页面的标题、网址。设置 TACIT_PRIVACY=local，就只问你自己电脑上的模型。不设置 key、也不指定服务器，Tacit 不会把任何东西发出你的电脑。

以 MIT 许可证开源。
隐私政策：https://github.com/wujiajunhahah/tacit/blob/main/PRIVACY.md
```

## Links

| Field | Value |
|---|---|
| Homepage URL | `https://github.com/wujiajunhahah/tacit` |
| Support URL | `https://github.com/wujiajunhahah/tacit/issues` |
| Privacy policy URL (Privacy practices tab) | `https://github.com/wujiajunhahah/tacit/blob/main/PRIVACY.md` |
| Mature content | No |

The privacy policy URL only works once `PRIVACY.md` is pushed to `main`.

## Graphic assets

Rendered by `bun run store` from the demo site with the built extension (see `scripts/store.ts`). Upload the screenshots in this order; the first one is the thumbnail people see in search.

| Dashboard field | File |
|---|---|
| Store icon (128×128) | `icon-128.png` |
| Screenshot 1 | `screenshot-1-intent.png` |
| Screenshot 2 | `screenshot-2-handoff.png` |
| Screenshot 3 | `screenshot-3-command.png` |
| Screenshot 4 | `screenshot-4-feed.png` |
| Screenshot 5 | `screenshot-5-local.png` |
| Small promo tile (440×280) | `promo-small.png` |
| Marquee promo tile (1400×560) | Optional; only needed to be featured in the marquee. Not made. |
| Promo video | Optional. `docs/tacit-demo.mp4` is attached to each GitHub release; the field takes a YouTube link only. |
