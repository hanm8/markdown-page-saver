import './style.css';

const isChrome = !!(globalThis as any).chrome?.runtime;
const AI_OPTIONS = { expectedOutputLanguages: ['en'] };

type AiState = 'unavailable' | 'no-api' | 'downloadable' | 'downloading' | 'readily' | 'available' | 'no';

async function detectAi(): Promise<{ state: AiState; debug: string }> {
  const g = globalThis as any;

  if (typeof g.LanguageModel === 'undefined') {
    return { state: 'no-api', debug: 'No LanguageModel global' };
  }

  try {
    // availability() returns: 'readily', 'downloadable', 'downloading', 'unavailable'
    const avail: string = await g.LanguageModel.availability();
    if (avail === 'unavailable') return { state: 'no', debug: `availability: ${avail}` };
    return { state: avail as AiState, debug: `availability: ${avail}` };
  } catch (err) {
    return { state: 'no-api', debug: `availability error: ${err}` };
  }
}

async function init() {
  const aiResult = isChrome ? await detectAi() : { state: 'unavailable' as AiState, debug: '' };
  const aiState = aiResult.state;
  const aiDebug = aiResult.debug;

  const statusMap: Record<string, { text: string; cls: string }> = {
    'unavailable': { text: 'Chrome only — not available in this browser', cls: 'unavailable' },
    'no-api': { text: 'Not available', cls: 'unavailable' },
    'no': { text: 'Not available', cls: 'unavailable' },
    'downloadable': { text: 'Gemini Nano available — click "Download Model" to install (~1.7GB)', cls: 'downloading' },
    'downloading': { text: 'Gemini Nano downloading — please wait...', cls: 'downloading' },
    'after-download': { text: 'Gemini Nano downloading — please wait...', cls: 'downloading' },
    'readily': { text: 'Gemini Nano ready', cls: 'available' },
    'available': { text: 'Gemini Nano ready', cls: 'available' },
  };

  const status = statusMap[aiState] || statusMap['no-api'];
  const canEnable = aiState === 'readily' || aiState === 'available';
  const showDownload = aiState === 'downloadable';
  const isDownloading = aiState === 'downloading' || aiState === 'after-download';

  document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
    <h1>Markdown Page Saver Settings</h1>

    <div class="field">
      <label for="subfolder">Download subfolder</label>
      <div class="hint">Files save to Downloads/&lt;subfolder&gt;/filename.md</div>
      <input type="text" id="subfolder" placeholder="md-clips" />
    </div>

    <div class="field">
      <label for="format">Save format</label>
      <select id="format">
        <option value="md" ${'{md}' === '{md}' ? 'selected' : ''}>Markdown (.md)</option>
        <option value="epub">EPUB (.epub)</option>
      </select>
    </div>

    <div class="field">
      <div class="toggle-row">
        <div class="toggle-label">
          <span class="name">AI Summary <span class="badge">Beta</span></span>
          <span class="desc">Use Chrome's built-in AI to add a summary to frontmatter (English only)</span>
          <span class="ai-status ${status.cls}">${status.text}</span>
          ${showDownload ? `<button id="download-model-btn" class="download-btn">Download Model</button>` : ''}
          ${isDownloading ? `<button id="refresh-btn" class="download-btn">Check Again</button>` : ''}
          ${!canEnable && !showDownload && !isDownloading && isChrome ? `
          <div class="ai-setup-steps">
            <p>To enable Gemini Nano:</p>
            <ol>
              <li><a href="#" class="flag-link" data-url="chrome://flags/#optimization-guide-on-device-model">chrome://flags/#optimization-guide-on-device-model</a> → <strong>Enabled BypassPerfRequirement</strong></li>
              <li><a href="#" class="flag-link" data-url="chrome://flags/#prompt-api-for-gemini-nano">chrome://flags/#prompt-api-for-gemini-nano</a> → <strong>Enabled</strong></li>
              <li>Relaunch Chrome</li>
            </ol>
          </div>` : ''}
        </div>
        <input type="checkbox" id="ai-toggle" ${!canEnable ? 'disabled' : ''} />
      </div>
    </div>

    <button id="save-btn">Save</button>
    <div id="save-status"></div>
    <div class="debug-info">${aiDebug}</div>
  `;

  // Download model button
  const downloadBtn = document.querySelector('#download-model-btn');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', async () => {
      const btn = downloadBtn as HTMLButtonElement;
      btn.disabled = true;
      btn.textContent = 'Downloading...';
      const statusSpan = document.querySelector('.ai-status')!;
      statusSpan.textContent = 'Downloading Gemini Nano — this may take a few minutes...';

      try {
        const g = globalThis as any;
        const session = await g.LanguageModel.create(AI_OPTIONS);
        session.destroy();
        statusSpan.textContent = 'Gemini Nano ready';
        statusSpan.className = 'ai-status available';
        btn.remove();
        const toggle = document.querySelector<HTMLInputElement>('#ai-toggle')!;
        toggle.disabled = false;
        toggle.checked = true;
      } catch (err) {
        btn.textContent = 'Retry Download';
        (btn as HTMLButtonElement).disabled = false;
        statusSpan.textContent = `Download failed: ${err}`;
      }
    });
  }

  // Refresh button for downloading state
  const refreshBtn = document.querySelector('#refresh-btn');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => location.reload());
  }

  // Open chrome://flags links
  document.querySelectorAll('.flag-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const url = (e.currentTarget as HTMLElement).dataset.url;
      if (url) browser.tabs.create({ url });
    });
  });

  // Load saved settings
  const settings = await browser.storage.local.get({
    subfolder: 'md-clips',
    format: 'md',
    aiEnabled: true,
  });

  const subfolderInput = document.querySelector<HTMLInputElement>('#subfolder')!;
  const formatSelect = document.querySelector<HTMLSelectElement>('#format')!;
  const aiToggle = document.querySelector<HTMLInputElement>('#ai-toggle')!;

  subfolderInput.value = settings.subfolder;
  formatSelect.value = settings.format;
  aiToggle.checked = settings.aiEnabled;

  document.querySelector('#save-btn')!.addEventListener('click', async () => {
    await browser.storage.local.set({
      subfolder: subfolderInput.value.trim() || 'md-clips',
      format: formatSelect.value,
      aiEnabled: aiToggle.checked,
    });

    const statusDiv = document.querySelector<HTMLDivElement>('#save-status')!;
    statusDiv.textContent = 'Settings saved!';
    setTimeout(() => {
      statusDiv.textContent = '';
    }, 2000);
  });
}

init();
