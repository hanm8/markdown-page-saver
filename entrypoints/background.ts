import JSZip from 'jszip';

const AI_OPTIONS = { expectedOutputLanguages: ['en'] };

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'SAVE_PAGE') {
      handleSavePage(message.tabId)
        .then((result) => sendResponse(result))
        .catch((err) => sendResponse({ success: false, error: String(err) }));
      return true;
    }
    if (message.type === 'CHECK_AI') {
      checkAiStatus().then((result) => sendResponse(result));
      return true;
    }
  });
});

function getLanguageModel(): any {
  if (typeof (globalThis as any).LanguageModel !== 'undefined') {
    return (globalThis as any).LanguageModel;
  }
  if ((globalThis as any).ai?.languageModel) {
    return (globalThis as any).ai.languageModel;
  }
  return null;
}

async function checkAiStatus(): Promise<{ available: string; debug: string }> {
  try {
    const lm = getLanguageModel();
    if (!lm) return { available: 'no-api', debug: 'No AI API found' };
    if (typeof lm.availability === 'function') {
      const avail = await lm.availability();
      return { available: avail, debug: `availability: ${avail}` };
    }
    return { available: 'no-api', debug: 'No availability method' };
  } catch (err) {
    return { available: 'no-api', debug: `Error: ${err}` };
  }
}

interface PageData {
  title: string;
  html: string;
  markdown: string;
  url: string;
  meta: { description: string; author: string; siteName: string; published: string; tags: string };
}

async function handleSavePage(tabId: number) {
  let results;
  try {
    results = await browser.tabs.sendMessage(tabId, { type: 'EXTRACT_CONTENT' });
  } catch {
    throw new Error('Please reload the page and try again');
  }

  const { title, html, markdown: rawMarkdown, url, meta } = results as PageData;
  const date = new Date().toISOString().split('T')[0];
  const subfolder = await getSubfolder();
  const format = await getFormat();
  const aiEnabled = await getAiEnabled();
  let summary: string | null = null;

  console.log(`[MPS] Format: ${format}, AI: ${aiEnabled}, HTML: ${html.length} chars`);

  if (format === 'epub') {
    let cleanedHtml = html;
    if (aiEnabled) {
      console.log('[MPS] AI cleaning HTML for EPUB...');
      cleanedHtml = await aiCleanupHtml(html);
      summary = await generateSummary(rawMarkdown, meta.description);
    }
    console.log('[MPS] Saving EPUB...');
    return await saveAsEpub({ title, html: cleanedHtml, url, meta, summary, date, subfolder });
  }

  // Turndown does the faithful conversion, LLM only cleans up noise
  let finalMarkdown: string;
  if (aiEnabled) {
    console.log('[MPS] AI cleaning up Turndown markdown...');
    finalMarkdown = await aiCleanupMarkdown(rawMarkdown);
    console.log(`[MPS] Cleaned markdown: ${finalMarkdown.length} chars (was ${rawMarkdown.length})`);
    summary = await generateSummary(finalMarkdown, meta.description);
    console.log(`[MPS] Summary: ${summary?.slice(0, 80) || 'none'}`);
  } else {
    finalMarkdown = rawMarkdown;
  }
  console.log('[MPS] Saving markdown...');
  return await saveAsMarkdown({ title, rawMarkdown: finalMarkdown, url, meta, summary, date, subfolder });
}

async function saveAsMarkdown(opts: {
  title: string; rawMarkdown: string; url: string; date: string; subfolder: string;
  meta: PageData['meta']; summary: string | null;
}) {
  const { title, rawMarkdown, url, meta, summary, date, subfolder } = opts;
  let frontmatter = `---\ntitle: "${escapeYaml(title)}"\nurl: ${url}\ndate: ${date}\n`;
  if (meta.author) frontmatter += `author: "${escapeYaml(meta.author)}"\n`;
  if (meta.siteName) frontmatter += `site: "${escapeYaml(meta.siteName)}"\n`;
  if (meta.published) frontmatter += `published: ${meta.published.split('T')[0]}\n`;
  if (meta.tags) frontmatter += `tags: [${meta.tags.split(',').map(t => t.trim()).join(', ')}]\n`;
  if (summary) {
    frontmatter += `summary: "${escapeYaml(summary)}"\n`;
  } else if (meta.description) {
    frontmatter += `description: "${escapeYaml(meta.description)}"\n`;
  }
  frontmatter += '---\n\n';
  const markdown = frontmatter + rawMarkdown;
  const filename = sanitizeFilename(title) + '.md';
  const filepath = subfolder ? `${subfolder}/${filename}` : filename;
  const dataUrl = 'data:text/markdown;base64,' + btoa(unescape(encodeURIComponent(markdown)));
  const downloadId = await browser.downloads.download({ url: dataUrl, filename: filepath, saveAs: false });
  return { success: true, downloadId };
}

async function saveAsEpub(opts: {
  title: string; html: string; url: string; date: string; subfolder: string;
  meta: PageData['meta']; summary: string | null;
}) {
  const { title, html, url, meta, summary, date, subfolder } = opts;
  const author = meta.author || meta.siteName || 'Unknown';
  const desc = summary || meta.description || '';
  const uid = `urn:uuid:${crypto.randomUUID()}`;

  const zip = new JSZip();

  // mimetype must be first and uncompressed
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // container.xml
  zip.file('META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`);

  // content.opf
  zip.file('OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">${uid}</dc:identifier>
    <dc:title>${escapeXml(title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:date>${date}</dc:date>
    <dc:description>${escapeXml(desc)}</dc:description>
    <dc:source>${escapeXml(url)}</dc:source>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z/, 'Z')}</meta>
  </metadata>
  <manifest>
    <item id="chapter1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  </manifest>
  <spine>
    <itemref idref="chapter1"/>
  </spine>
</package>`);

  // nav.xhtml
  zip.file('OEBPS/nav.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>Navigation</title></head>
<body>
  <nav epub:type="toc">
    <ol><li><a href="chapter1.xhtml">${escapeXml(title)}</a></li></ol>
  </nav>
</body>
</html>`);

  // chapter1.xhtml
  zip.file('OEBPS/chapter1.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${escapeXml(title)}</title></head>
<body>
  <h1>${escapeXml(title)}</h1>
  ${html}
</body>
</html>`);

  const blob = await zip.generateAsync({ type: 'arraybuffer' });
  const base64 = arrayBufferToBase64(blob);
  const dataUrl = 'data:application/epub+zip;base64,' + base64;
  const filename = sanitizeFilename(title) + '.epub';
  const filepath = subfolder ? `${subfolder}/${filename}` : filename;
  const downloadId = await browser.downloads.download({ url: dataUrl, filename: filepath, saveAs: false });
  return { success: true, downloadId };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function getSubfolder(): Promise<string> {
  const result = await browser.storage.local.get({ subfolder: 'md-clips' });
  return result.subfolder;
}

async function getFormat(): Promise<string> {
  const result = await browser.storage.local.get({ format: 'md' });
  return result.format;
}

async function getAiEnabled(): Promise<boolean> {
  const lm = getLanguageModel();
  if (!lm) return false;
  try {
    if (typeof lm.availability === 'function') {
      const avail = await lm.availability();
      if (avail !== 'readily' && avail !== 'available') return false;
    }
  } catch { return false; }
  const result = await browser.storage.local.get({ aiEnabled: true });
  return result.aiEnabled;
}

async function aiCleanupMarkdown(markdown: string): Promise<string> {
  try {
    const lm = getLanguageModel();
    if (!lm) return markdown;
    const session = await lm.create({
      ...AI_OPTIONS,
      systemPrompt: `You clean up Markdown text. Output ONLY the cleaned Markdown, nothing else.
Rules:
- DO NOT rewrite, paraphrase, or change any of the original text
- ONLY remove junk lines: cookie notices, "Share this article", "Subscribe to newsletter", "Follow us on", navigation breadcrumbs, ad placeholders, "Related articles", "Comments", social media links
- Keep ALL article content, headings, links, images, lists, tables, and code blocks exactly as they are
- Fix broken markdown formatting if you see any (unclosed links, stray HTML tags)
- The output should be the same text minus the junk lines`,
    });
    const truncated = markdown.slice(0, 3500);
    const rest = markdown.slice(3500);
    const result = await promptWithTimeout(session, `Remove junk lines from this Markdown. Keep all article content exactly as-is:\n\n${truncated}`, 30000);
    session.destroy();
    if (!result || result.length < 50) return markdown;
    return result + (rest ? '\n\n' + rest : '');
  } catch (err) {
    console.error('[MPS] AI cleanup markdown error:', err);
    return markdown;
  }
}

async function aiCleanupHtml(html: string): Promise<string> {
  try {
    const lm = getLanguageModel();
    if (!lm) return html;
    const session = await lm.create({
      ...AI_OPTIONS,
      systemPrompt: `You clean HTML content. Output ONLY the cleaned HTML, no explanations.
Rules:
- Remove noise: cookie banners, share buttons, subscription prompts, ad placeholders, navigation remnants
- Keep all semantic HTML structure: headings, paragraphs, lists, tables, links, images
- Do NOT change the content meaning — only remove junk elements
- Preserve all attributes on meaningful elements (href, src, alt)`,
    });
    const truncated = html.slice(0, 2500);
    const rest = html.slice(2500);
    const cleaned = await promptWithTimeout(session, `Clean up this HTML:\n\n${truncated}`, 20000);
    session.destroy();
    return (cleaned || truncated) + rest;
  } catch (err) {
    console.error('[MPS] AI cleanup HTML error:', err);
    return html;
  }
}

async function promptWithTimeout(session: any, prompt: string, ms: number): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    const result = await session.prompt(prompt, { signal: controller.signal });
    clearTimeout(timeout);
    return result?.trim() || null;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}

async function generateSummary(markdown: string, existingDesc: string): Promise<string | null> {
  try {
    const lm = getLanguageModel();
    if (!lm) return null;
    const session = await lm.create({
      ...AI_OPTIONS,
      systemPrompt: 'You are a precise summarizer. Output only the summary text, nothing else. No markdown, no labels, no prefixes.',
    });
    const truncated = markdown.slice(0, 3000);
    const prompt = existingDesc
      ? `The following article has this description: "${existingDesc}"\n\nBased on the full content below, write a better 1-2 sentence summary that captures the key insight:\n\n${truncated}`
      : `Write a 1-2 sentence summary capturing the key insight of this article:\n\n${truncated}`;
    const summary = await promptWithTimeout(session, prompt, 15000);
    session.destroy();
    return summary;
  } catch (err) {
    console.error('[MPS] AI summary error:', err);
    return null;
  }
}

function sanitizeFilename(title: string): string {
  return title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, '-').toLowerCase().slice(0, 100);
}

function escapeYaml(str: string): string {
  return str.replace(/"/g, '\\"');
}
