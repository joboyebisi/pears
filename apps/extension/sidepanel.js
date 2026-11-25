// Pears Extension Side Panel Logic (November 2026)
// Registered Firebase App: Pears Extension (1:100628703692:web:703ce98dffebe5760bd569)

const DEFAULT_PEARS_WEB_URL = 'https://pears-web-100628703692.us-central1.run.app';

const pageTitleEl = document.getElementById('pageTitle');
const pageUrlEl = document.getElementById('pageUrl');
const nanoPillEl = document.getElementById('nanoPill');
const webBaseUrlInput = document.getElementById('webBaseUrl');
const summaryCardEl = document.getElementById('summaryCard');
const summaryBoxEl = document.getElementById('summaryBox');

let currentTab = { title: '', url: '' };

async function init() {
  // Load saved Pears Web URL (Google Cloud Run assigned URL)
  const stored = await chrome.storage.local.get(['pearsWebUrl']);
  webBaseUrlInput.value = stored.pearsWebUrl || DEFAULT_PEARS_WEB_URL;

  webBaseUrlInput.addEventListener('change', () => {
    const val = webBaseUrlInput.value.trim().replace(/\/$/, '') || DEFAULT_PEARS_WEB_URL;
    chrome.storage.local.set({ pearsWebUrl: val });
  });

  // Detect Chrome Built-in Gemini Nano availability
  try {
    if (window.LanguageModel?.availability) {
      const status = await window.LanguageModel.availability();
      nanoPillEl.textContent =
        status === 'available' ? 'Gemini Nano Ready' : 'Cloud Fallback';
    } else {
      nanoPillEl.textContent = 'Cloud Fallback';
    }
  } catch {
    nanoPillEl.textContent = 'Cloud Fallback';
  }

  // Read active tab metadata
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    currentTab = { title: tab.title || 'Captured Study Tab', url: tab.url || '' };
    pageTitleEl.textContent = currentTab.title;
    pageUrlEl.textContent = currentTab.url;
  }
}

async function extractTabSelectionOrText() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return '';
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const sel = window.getSelection()?.toString()?.trim();
        if (sel && sel.length > 30) return sel.slice(0, 6000);
        return (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 6000);
      },
    });
    return result || '';
  } catch {
    return '';
  }
}

document.getElementById('openWorkspaceBtn').addEventListener('click', async () => {
  const base = (webBaseUrlInput.value.trim() || DEFAULT_PEARS_WEB_URL).replace(/\/$/, '');
  const isYoutube = /(youtube\.com|youtu\.be)/i.test(currentTab.url);
  const params = new URLSearchParams();
  params.set('title', currentTab.title);
  if (isYoutube) {
    params.set('url', currentTab.url);
  } else {
    const excerpt = await extractTabSelectionOrText();
    params.set('text', excerpt.slice(0, 2000) || currentTab.url);
  }
  chrome.tabs.create({ url: `${base}/?${params.toString()}` });
});

document.getElementById('quickSummarizeBtn').addEventListener('click', async () => {
  summaryCardEl.style.display = 'block';
  summaryBoxEl.textContent = 'Summarizing concisely on-device…';
  const excerpt = await extractTabSelectionOrText();

  if (!excerpt) {
    summaryBoxEl.textContent = 'Could not read page text. Tap "Open in Pears Workspace" above.';
    return;
  }

  try {
    if (window.LanguageModel?.create) {
      const session = await window.LanguageModel.create({
        systemPrompt:
          'You are Pears, a calm learning assistant for neurodivergent students. Give 4 short, non-verbose bullet points in plain English.',
      });
      const out = await session.prompt(
        `Summarize "${currentTab.title}" in 4 short bullets:\n\n${excerpt.slice(0, 4500)}`
      );
      summaryBoxEl.textContent = out;
      session.destroy?.();
      return;
    }
  } catch {
    // Fall through
  }

  // Offline non-Nano fallback: concise top sentences
  const sentences = excerpt
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.length > 20)
    .slice(0, 4)
    .map((s) => `• ${s}`)
    .join('\n');
  summaryBoxEl.textContent =
    sentences || 'Enable Chrome Gemini Nano or open in Pears Workspace for cloud summary.';
});

void init();
