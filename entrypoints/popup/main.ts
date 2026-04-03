import './style.css';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <h1>Markdown Page Saver</h1>
  <button id="save-btn">Save as Markdown</button>
  <div id="status"></div>
  <div class="footer">
    <a href="#" id="options-link">Settings</a>
  </div>
`;

const saveBtn = document.querySelector<HTMLButtonElement>('#save-btn')!;
const statusEl = document.querySelector<HTMLDivElement>('#status')!;

saveBtn.addEventListener('click', async () => {
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';
  statusEl.textContent = '';

  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab');

    const response = await browser.runtime.sendMessage({ type: 'SAVE_PAGE', tabId: tab.id });

    if (response?.success) {
      saveBtn.textContent = 'Saved!';
      saveBtn.classList.add('success');
      statusEl.textContent = 'Markdown file saved to Downloads';
    } else {
      throw new Error(response?.error || 'Save failed');
    }

    setTimeout(() => {
      saveBtn.textContent = 'Save as Markdown';
      saveBtn.classList.remove('success');
      saveBtn.disabled = false;
    }, 2000);
  } catch (err) {
    saveBtn.textContent = 'Failed';
    saveBtn.classList.add('error');
    statusEl.textContent = err instanceof Error ? err.message : 'Unknown error';

    setTimeout(() => {
      saveBtn.textContent = 'Save as Markdown';
      saveBtn.classList.remove('error');
      saveBtn.disabled = false;
    }, 2000);
  }
});

document.querySelector('#options-link')!.addEventListener('click', (e) => {
  e.preventDefault();
  browser.runtime.openOptionsPage();
});
