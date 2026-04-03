import { Readability } from '@mozilla/readability';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  linkStyle: 'inlined',
});
turndown.use(gfm);

// Ensure all links are preserved, including those with relative URLs
turndown.addRule('links', {
  filter: 'a',
  replacement(content, node) {
    const el = node as HTMLAnchorElement;
    const href = el.getAttribute('href');
    if (!href || href === '#') return content;
    // Resolve relative URLs to absolute
    const absoluteHref = el.href || href;
    const title = el.title ? ` "${el.title}"` : '';
    return `[${content}](${absoluteHref}${title})`;
  },
});

export default defineContentScript({
  matches: ['<all_urls>'],
  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message.type === 'EXTRACT_CONTENT') {
        const result = extractContent();
        sendResponse(result);
        return true;
      }
    });
  },
});

function extractContent() {
  const clone = document.cloneNode(true) as Document;
  const reader = new Readability(clone);
  const article = reader.parse();

  let html: string;
  let title: string;

  if (article) {
    html = article.content;
    title = article.title || document.title;
  } else {
    const fallbackClone = document.body.cloneNode(true) as HTMLElement;
    const junkSelectors = ['script', 'style', 'noscript', 'svg', 'iframe', 'canvas'];
    junkSelectors.forEach((sel) => {
      fallbackClone.querySelectorAll(sel).forEach((el) => el.remove());
    });
    html = fallbackClone.innerHTML;
    title = document.title;
  }

  // Convert to markdown in content script (has DOM access for Turndown)
  const markdown = turndown.turndown(html);

  // Extract page metadata (OG tags, meta tags)
  const meta = extractMeta();

  return {
    title,
    html,
    markdown,
    url: window.location.href,
    meta,
  };
}

function extractMeta() {
  const get = (name: string): string =>
    document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)
      ?.getAttribute('content') ?? '';

  return {
    description: get('og:description') || get('description'),
    author: get('author') || get('article:author'),
    siteName: get('og:site_name'),
    published: get('article:published_time'),
    tags: get('article:tag') || get('keywords'),
  };
}
