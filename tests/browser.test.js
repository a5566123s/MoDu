'use strict';

/*
 * Browser regression tests for MoDu.
 *
 * Run:
 *   cd tests
 *   npm ci
 *   npm test
 *
 * Set BROWSER_PATH to force a specific Chromium-based browser executable.
*  Native WebView2 save tests live in tests/native/ and are run manually on Windows.
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const APP_URL = pathToFileURL(path.join(ROOT, 'app', 'index.html')).href;

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function hashFile(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }

function candidateBrowsers() {
  const list = [];
  if (process.env.BROWSER_PATH) list.push(process.env.BROWSER_PATH);
  list.push(
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Users\\NAS\\AppData\\Local\\CentBrowser\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  );
  return [...new Set(list)].filter(p => { try { return fs.existsSync(p); } catch (e) { return false; } });
}

let browserPath = null;
async function launchBrowser(profileDir, downloadDir) {
  const args = ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files', '--user-data-dir=' + profileDir];
  const errors = [];
  if (!browserPath) {
    const candidates = candidateBrowsers();
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      const probeProfile = profileDir + '-probe-' + i;
      try {
        const test = await puppeteer.launch({
          executablePath: candidate,
          headless: true,
          args: ['--no-sandbox', '--disable-gpu', '--allow-file-access-from-files', '--user-data-dir=' + probeProfile],
          defaultViewport: { width: 1440, height: 1000 }
        });
        await test.close();
        browserPath = candidate;
        break;
      } catch (e) {
        errors.push(path.basename(candidate) + ': ' + e.message.split('\n')[0]);
      }
    }
    if (!browserPath) throw new Error('No usable Chromium browser found. Set BROWSER_PATH. Tried:\n' + errors.join('\n'));
  }
  const browser = await puppeteer.launch({
    executablePath: browserPath,
    headless: true,
    args,
    defaultViewport: { width: 1440, height: 1000 }
  });
  const page = await browser.newPage();
  const client = await page.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir }).catch(() => {});
  return { browser, page };
}

async function closeBrowser(browser) {
  try {
    await Promise.race([browser.close(), sleep(2500)]);
  } catch (e) { /* ignore */ }
}

function downloadedMarkdown(downloadDir) {
  return fs.readdirSync(downloadDir).filter(f => f.toLowerCase().endsWith('.md')).map(f => path.join(downloadDir, f));
}

async function waitForDownload(downloadDir, timeoutMs) {
  const end = Date.now() + (timeoutMs || 8000);
  while (Date.now() < end) {
    const files = downloadedMarkdown(downloadDir);
    if (files.length) return files[0];
    await sleep(150);
  }
  return null;
}

async function waitReadMode(page) {
  await page.waitForFunction(() => !document.getElementById('article').classList.contains('editing'), { timeout: 8000 });
  await sleep(250);
}

async function focusEndOfFirstParagraph(page) {
  await page.evaluate(() => {
    const p = document.querySelector('#content p');
    const range = document.createRange();
    range.selectNodeContents(p);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.getElementById('content').focus();
  });
}

(async () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'modu-tests-'));
  const downloadDir = path.join(workDir, 'downloads');
  const profileDir = path.join(workDir, 'profile');
  fs.mkdirSync(downloadDir, { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });
  const results = [];
  let browser = null;

  try {
    const launched = await launchBrowser(profileDir, downloadDir);
    browser = launched.browser;
    const page = launched.page;
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', async d => { await d.accept(); });

    // 1. No edits: "保存/完成" and source toggle must not trigger a download/save.
    await page.goto(APP_URL + '?sample=1', { waitUntil: 'load' });
    await sleep(700);
    await page.click('#editBtn');
    await sleep(300);
    await page.click('#editSave');
    await waitReadMode(page);
    assert.strictEqual(downloadedMarkdown(downloadDir).length, 0, 'no-op save must not download/write');
    await page.click('#editBtn');
    await sleep(250);
    await page.click('#sourceToggle');
    await sleep(200);
    await page.click('#editSave');
    await waitReadMode(page);
    assert.strictEqual(downloadedMarkdown(downloadDir).length, 0, 'source toggle without edits must not save');
    results.push('no-op edit save and source-toggle save write nothing');

    // 2. Actual edit: format warning first, then download Markdown with safe round-trip.
    await page.click('#editBtn');
    await sleep(300);
    await focusEndOfFirstParagraph(page);
    await page.keyboard.type(' BROWSEREDIT');
    await sleep(150);
    await page.click('#editSave');
    await page.waitForFunction(() => !document.getElementById('formatWarningModal').hidden, { timeout: 4000 });
    assert.strictEqual(downloadedMarkdown(downloadDir).length, 0, 'format warning must appear before writing');
    await page.click('#formatContinue');
    const savedFile = await waitForDownload(downloadDir);
    assert(savedFile, 'edited document should be downloaded');
    await waitReadMode(page);
    const savedText = fs.readFileSync(savedFile, 'utf8');
    assert(savedText.includes('BROWSEREDIT'), 'saved Markdown contains the edit');
    assert(savedText.startsWith('---'), 'front matter preserved');
    assert(savedText.includes('assets/cover.svg'), 'relative image path preserved');
    assert(savedText.includes('| 能力 |'), 'table preserved');
    assert(/^\s*-\s+\[x\]/m.test(savedText), 'task list preserved');
    assert(savedText.includes('~~删除线~~'), 'strikethrough preserved');
    assert(savedText.includes('```javascript'), 'code fence language preserved');
    assert(!savedText.includes('doc1.local') && !savedText.includes('file:///'), 'no WebView virtual URLs leak into Markdown');
    results.push('edited document crosses format warning, downloads, and round-trips safely');

    // 3. Open a UTF-8 BOM + CRLF file with Chinese filename and emoji.
    fs.writeFileSync(path.join(workDir, 'noop-check.md'), 'placeholder');
    const bomFile = path.join(workDir, '中文 名称 😀.md');
    fs.writeFileSync(bomFile, '\uFEFF# 标题 😀\r\n\r\n第一行\r\n第二行\r\n', 'utf8');
    await page.goto(APP_URL, { waitUntil: 'load' });
    await sleep(300);
    const input = await page.$('#hiddenFileInput');
    await input.uploadFile(bomFile);
    await page.waitForFunction(() => !document.getElementById('article').hidden && document.getElementById('content').textContent.includes('标题'), { timeout: 5000 });
    await sleep(300);
    const opened = await page.evaluate(() => ({
      h1: document.querySelector('#content h1').textContent,
      text: document.getElementById('content').textContent
    }));
    assert(opened.h1.includes('😀'), 'emoji heading decoded');
    assert(opened.text.includes('第一行') && opened.text.includes('第二行'), 'CRLF body decoded');
    results.push('UTF-8 BOM/CRLF/Chinese path/emoji open correctly');

    // 3b. External link variants are normalized to target=_blank system-browser URLs.
    const linkFile = path.join(workDir, 'links.md');
    fs.writeFileSync(linkFile, '# Links\n\n[HTTPS](https://example.com)\n\n[www](www.example.com/path)\n\n[proto](//example.com)\n\n[mail](mailto:a@example.com)\n\n[local](other.md)\n', 'utf8');
    await page.goto(APP_URL, { waitUntil: 'load' });
    await sleep(250);
    const linkInput = await page.$('#hiddenFileInput');
    await linkInput.uploadFile(linkFile);
    await page.waitForFunction(() => !document.getElementById('article').hidden && document.getElementById('content').textContent.includes('HTTPS'), { timeout: 5000 });
    await sleep(250);
    const links = await page.evaluate(() => [...document.querySelectorAll('#content a[href]')].map(a => ({
      text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target')
    })));
    const byText = Object.fromEntries(links.map(l => [l.text, l]));
    assert.strictEqual(byText.HTTPS.href, 'https://example.com', 'https link kept');
    assert.strictEqual(byText.HTTPS.target, '_blank', 'https link opens outside');
    assert.strictEqual(byText.www.href, 'https://www.example.com/path', 'www-only link normalized');
    assert.strictEqual(byText.www.target, '_blank', 'www link opens outside');
    assert.strictEqual(byText.proto.href, 'https://example.com', 'protocol-relative link normalized');
    assert.strictEqual(byText.proto.target, '_blank', 'protocol-relative link opens outside');
    assert.strictEqual(byText.mail.href, 'mailto:a@example.com', 'mailto kept');
    assert.strictEqual(byText.mail.target, '_blank', 'mailto opens outside');
    assert.strictEqual(byText.local.target, null, 'relative .md link stays in-app');
    results.push('external link variants normalize to system-browser URLs');

    // 4. New blank document: create, cancel returns to home; create, type, save downloads.
    await page.goto(APP_URL, { waitUntil: 'load' });
    await sleep(300);
    await page.click('#emptyNewBtn');
    await sleep(350);
    const blank = await page.evaluate(() => ({
      editing: document.getElementById('article').classList.contains('editing'),
      empty: document.getElementById('content').innerHTML === '',
      name: document.getElementById('metaFile').textContent
    }));
    assert(blank.editing && blank.empty && blank.name === '未命名.md', 'new blank document starts in edit mode');
    await page.click('#editCancel');
    await sleep(300);
    const returnedHome = await page.evaluate(() => !document.getElementById('empty').hidden && document.getElementById('article').hidden);
    assert(returnedHome, 'cancel new blank returns to empty state');
    fs.readdirSync(downloadDir).forEach(f => fs.unlinkSync(path.join(downloadDir, f)));
    await page.click('#newBtn');
    await sleep(300);
    await page.evaluate(() => document.getElementById('content').focus());
    await page.keyboard.type('Hello new document');
    await sleep(150);
    await page.click('#editSave');
    const newFile = await waitForDownload(downloadDir);
    assert(newFile, 'new document save downloads a file');
    assert.strictEqual(path.basename(newFile), '未命名.md');
    assert(fs.readFileSync(newFile, 'utf8').includes('Hello new document'), 'new document content saved');
    await waitReadMode(page);
    results.push('new blank document create/cancel/save works');

    // 5. Draft survives closing without saving and can be restored after relaunch.
    await closeBrowser(browser);
    browser = null;
    const draftProfile = path.join(workDir, 'draft-profile');
    fs.mkdirSync(draftProfile, { recursive: true });
    const draftDownload = path.join(workDir, 'draft-downloads');
    fs.mkdirSync(draftDownload, { recursive: true });
    let second = await launchBrowser(draftProfile, draftDownload);
    await second.page.goto(APP_URL, { waitUntil: 'load' });
    await sleep(300);
    await second.page.click('#sampleBtn');
    await sleep(400);
    await second.page.click('#editBtn');
    await sleep(250);
    await focusEndOfFirstParagraph(second.page);
    await second.page.keyboard.type(' DRAFTBROWSER');
    await sleep(1200);
    const storedDraft = await second.page.evaluate(() => {
      const drafts = JSON.parse(localStorage.getItem('modu.drafts') || '{}');
      const keys = Object.keys(drafts);
      return keys.length === 1 && drafts[keys[0]].text.includes('DRAFTBROWSER');
    });
    assert(storedDraft, 'draft is persisted locally while editing');
    await second.page.close({ runBeforeUnload: false });
    await closeBrowser(second.browser);
    second = await launchBrowser(draftProfile, draftDownload);
    second.page.on('dialog', async d => { await d.accept(); });
    await second.page.goto(APP_URL, { waitUntil: 'load' });
    await sleep(1100);
    const draftPrompt = await second.page.evaluate(() => !document.getElementById('draftModal').hidden);
    assert(draftPrompt, 'draft prompt appears after restart');
    await second.page.click('#draftList button[data-restore]');
    await second.page.waitForFunction(() => document.getElementById('article').classList.contains('editing') && document.getElementById('content').textContent.includes('DRAFTBROWSER'), { timeout: 5000 });
    await second.page.click('#editCancel');
    await sleep(400);
    const draftAfterCancel = await second.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('modu.drafts') || '{}')).length);
    assert.strictEqual(draftAfterCancel, 0, 'discarding restored draft clears it');
    results.push('draft auto-save, crash recovery prompt and restore work');
    await closeBrowser(second.browser);

    assert.deepStrictEqual(errors, [], 'no page errors');
    console.log('PASS');
    results.forEach(r => console.log('  - ' + r));
  } finally {
    if (browser) await closeBrowser(browser);
    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* browser may still hold a profile lock */ }
  }
  process.exit(0);
})().catch(e => {
  console.error('FAIL');
  console.error(e && e.stack ? e.stack : e);
  process.exit(1);
});
