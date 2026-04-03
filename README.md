# Markdown Page Saver

A browser extension that converts web pages into clean Markdown or EPUB files with one click. Uses [Readability](https://github.com/mozilla/readability) to extract article content and [Turndown](https://github.com/mixmark-io/turndown) for faithful HTML-to-Markdown conversion.

Optionally uses Chrome's built-in **Gemini Nano** AI to clean up noise (cookie banners, share buttons, navigation remnants) and generate a frontmatter summary.

## Features

- **One-click save** — click the extension icon, hit save, done
- **Markdown output** with YAML frontmatter (title, URL, date, author, tags, etc.)
- **EPUB output** — save articles as e-books for offline reading
- **AI cleanup** (optional) — uses Chrome's on-device Gemini Nano to strip junk and add summaries
- **Configurable download folder** — saves to `Downloads/<subfolder>/`
- **GFM support** — tables, strikethrough, task lists via [turndown-plugin-gfm](https://github.com/mixmark-io/turndown/tree/master/packages/turndown-plugin-gfm)
- **Metadata extraction** — pulls Open Graph tags, author, publish date, keywords

## Install

### From source

```bash
git clone https://github.com/hanm8/markdown-page-saver.git
cd markdown-page-saver
npm install
npm run build
```

Then load the unpacked extension from `.output/chrome-mv3` in `chrome://extensions` (enable Developer mode).

### Development

```bash
npm run dev
```

This starts WXT in dev mode with hot reload.

## Usage

1. Navigate to any article or web page
2. Click the extension icon in the toolbar
3. Click **Save as Markdown**
4. The file is saved to your Downloads folder

### Settings

Open the extension options page to configure:

- **Download subfolder** — where files are saved (default: `md-clips`)
- **Save format** — Markdown (`.md`) or EPUB (`.epub`)
- **AI Summary** — toggle on-device AI cleanup and summary generation (Chrome only, requires Gemini Nano)

### Enabling Gemini Nano (optional)

1. Go to `chrome://flags/#optimization-guide-on-device-model` → **Enabled BypassPerfRequirement**
2. Go to `chrome://flags/#prompt-api-for-gemini-nano` → **Enabled**
3. Relaunch Chrome
4. In the extension settings, click **Download Model** if prompted (~1.7 GB)

## Output format

Saved Markdown files include YAML frontmatter:

```yaml
---
title: "Article Title"
url: https://example.com/article
date: 2026-04-04
author: "Author Name"
site: "Example Site"
published: 2026-03-15
tags: [javascript, web]
summary: "AI-generated summary of the article."
---
```

## Built with

- [WXT](https://wxt.dev) — next-gen browser extension framework
- [Readability](https://github.com/mozilla/readability) — article content extraction (same engine as Firefox Reader View)
- [Turndown](https://github.com/mixmark-io/turndown) — HTML to Markdown conversion
- [JSZip](https://stuk.github.io/jszip/) — EPUB generation
- [Chrome Built-in AI](https://developer.chrome.com/docs/ai/built-in) — on-device Gemini Nano for cleanup and summaries

## License

[MIT](LICENSE)
