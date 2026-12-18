/* ============================================================
   墨读 · Markdown Reader
   本地阅读器，无任何网络依赖。
   ============================================================ */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var STORAGE_KEY = 'modu.settings';
  var SIDEBAR_KEY = 'modu.sidebar';
  var isNative = !!(window.chrome && window.chrome.webview && window.chrome.webview.postMessage);

  var DEFAULT_SETTINGS = {
    theme: 'auto',
    fontSize: 18,
    font: 'sans',
    width: 'normal'
  };

  var settings = loadSettings();
  var state = {
    hasDoc: false,
    fileName: '',
    filePath: '',
    baseUrl: '',
    title: '',
    meta: {},
    headings: [],
    activeId: '',
    find: { ranges: [], index: -1, query: '' }
  };

  var els = {};
  var toastTimer = null;
  var findTimer = null;
  var dragDepth = 0;
  var scrollTicking = false;

  document.addEventListener('DOMContentLoaded', init);

  /* ------------------------------------------------------------
     初始化
     ------------------------------------------------------------ */

  function init() {
    cacheEls();
    applySettings();
    bindEvents();
    setupSanitizer();
    setupNativeBridge();
    syncSidebarMode();

    var params = new URLSearchParams(window.location.search);
    var openUrl = params.get('open');
    if (openUrl) {
      loadFromUrl(openUrl, params.get('name') || '文档.md', params.get('path') || '');
    } else if (params.get('sample') === '1') {
      openSample();
    } else {
      updateScrollState();
    }

    window.setTimeout(function () {
      if (location.hash && state.hasDoc) scrollToHash(location.hash);
    }, 120);
  }

  function cacheEls() {
    els.progress = $('#progress');
    els.sidebar = $('#sidebar');
    els.sidebarToggle = $('#sidebarToggle');
    els.homeBtn = $('#homeBtn');
    els.docChip = $('#docChip');
    els.docChipName = $('#docChipName');
    els.sidebarTitle = $('#sidebarTitle');
    els.sidebarFile = $('#sidebarFile');
    els.toc = $('#toc');
    els.tocCount = $('#tocCount');
    els.tocEmpty = $('#tocEmpty');
    els.statWords = $('#statWords');
    els.statTime = $('#statTime');
    els.statProgress = $('#statProgress');
    els.empty = $('#empty');
    els.article = $('#article');
    els.content = $('#content');
    els.metaFile = $('#metaFile');
    els.metaWords = $('#metaWords');
    els.metaTime = $('#metaTime');
    els.metaTags = $('#metaTags');
    els.filePill = $('#filePill');
    els.openBtn = $('#openBtn');
    els.emptyOpen = $('#emptyOpen');
    els.sampleBtn = $('#sampleBtn');
    els.findBtn = $('#findBtn');
    els.findbar = $('#findbar');
    els.findInput = $('#findInput');
    els.findCount = $('#findCount');
    els.findPrev = $('#findPrev');
    els.findNext = $('#findNext');
    els.findClose = $('#findClose');
    els.settingsBtn = $('#settingsBtn');
    els.settingsPanel = $('#settingsPanel');
    els.settingsClose = $('#settingsClose');
    els.themeBtn = $('#themeBtn');
    els.themeSeg = $('#themeSeg');
    els.fontSeg = $('#fontSeg');
    els.widthSeg = $('#widthSeg');
    els.fontSizeRange = $('#fontSizeRange');
    els.fontSizeValue = $('#fontSizeValue');
    els.fontMinus = $('#fontMinus');
    els.fontPlus = $('#fontPlus');
    els.resetSettings = $('#resetSettings');
    els.printBtn = $('#printBtn');
    els.scrim = $('#scrim');
    els.dropOverlay = $('#dropOverlay');
    els.lightbox = $('#lightbox');
    els.lightboxImg = $('#lightboxImg');
    els.lightboxClose = $('#lightboxClose');
    els.toast = $('#toast');

    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,.mdown,.mkd,.txt,text/markdown,text/plain';
    input.style.display = 'none';
    input.id = 'hiddenFileInput';
    document.body.appendChild(input);
    els.fileInput = input;
  }

  /* ------------------------------------------------------------
     设置与主题
     ------------------------------------------------------------ */

  function loadSettings() {
    var out = Object.assign({}, DEFAULT_SETTINGS);
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (saved.theme === 'light' || saved.theme === 'dark' || saved.theme === 'auto') out.theme = saved.theme;
      if (typeof saved.fontSize === 'number') out.fontSize = Math.min(23, Math.max(15, saved.fontSize));
      if (saved.font === 'serif' || saved.font === 'sans') out.font = saved.font;
      if (saved.width === 'narrow' || saved.width === 'normal' || saved.width === 'wide') out.width = saved.width;
    } catch (e) { /* 忽略损坏的本地设置 */ }
    return out;
  }

  function saveSettings() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch (e) {}
  }

  function resolvedTheme() {
    if (settings.theme === 'auto') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return settings.theme;
  }

  function applySettings() {
    applyTheme();
    applyFont();
    applyWidth();
    applySettingsUI();
  }

  function applyTheme() {
    var theme = resolvedTheme();
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = theme === 'dark' ? '#151410' : '#f4f1e9';
    if (els.themeBtn) els.themeBtn.title = theme === 'dark' ? '切换到浅色' : '切换到深色';
  }

  function applyFont() {
    document.documentElement.style.setProperty('--font-size', settings.fontSize + 'px');
    document.body.classList.toggle('font-serif', settings.font === 'serif');
  }

  function applyWidth() {
    document.body.classList.toggle('width-narrow', settings.width === 'narrow');
    document.body.classList.toggle('width-wide', settings.width === 'wide');
  }

  function applySettingsUI() {
    if (!els.themeSeg) return;
    $$('button', els.themeSeg).forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-theme-mode') === settings.theme);
    });
    $$('button', els.fontSeg).forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-font') === settings.font);
    });
    $$('button', els.widthSeg).forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-width') === settings.width);
    });
    els.fontSizeRange.value = String(settings.fontSize);
    els.fontSizeValue.textContent = settings.fontSize + 'px';
    var pct = ((settings.fontSize - 15) / (23 - 15)) * 100;
    els.fontSizeRange.style.setProperty('--fill', pct + '%');
  }

  function setTheme(mode) {
    settings.theme = mode;
    saveSettings();
    applyTheme();
    applySettingsUI();
  }

  function toggleTheme() {
    setTheme(resolvedTheme() === 'dark' ? 'light' : 'dark');
  }

  function setFontSize(n) {
    settings.fontSize = Math.min(23, Math.max(15, Math.round(n)));
    saveSettings();
    applyFont();
    applySettingsUI();
  }

  function setFont(font) {
    settings.font = font;
    saveSettings();
    applyFont();
    applySettingsUI();
  }

  function setWidth(width) {
    settings.width = width;
    saveSettings();
    applyWidth();
    applySettingsUI();
  }

  function resetSettings() {
    settings = Object.assign({}, DEFAULT_SETTINGS);
    saveSettings();
    applySettings();
    toast('已恢复默认阅读设置');
  }

  /* ------------------------------------------------------------
     事件绑定
     ------------------------------------------------------------ */

  function bindEvents() {
    els.openBtn.addEventListener('click', openFile);
    els.emptyOpen.addEventListener('click', openFile);
    els.sampleBtn.addEventListener('click', openSample);
    els.homeBtn.addEventListener('click', showEmpty);
    els.fileInput.addEventListener('change', function () {
      if (this.files && this.files[0]) readLocalFile(this.files[0]);
    });

    els.sidebarToggle.addEventListener('click', toggleSidebar);
    els.scrim.addEventListener('click', closeMobileSidebar);

    els.findBtn.addEventListener('click', openFind);
    els.findClose.addEventListener('click', closeFind);
    els.findPrev.addEventListener('click', function () { gotoMatch(state.find.index - 1); });
    els.findNext.addEventListener('click', function () { gotoMatch(state.find.index + 1); });
    els.findInput.addEventListener('input', function () {
      clearTimeout(findTimer);
      findTimer = setTimeout(function () {
        state.find.index = -1;
        runFind(true);
      }, 110);
    });
    els.findInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (state.find.index < 0) { runFind(true); return; }
        gotoMatch(state.find.index + (e.shiftKey ? -1 : 1));
      }
    });

    els.settingsBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleSettings();
    });
    els.settingsClose.addEventListener('click', closeSettings);
    els.themeBtn.addEventListener('click', toggleTheme);
    els.themeSeg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-theme-mode]');
      if (b) setTheme(b.getAttribute('data-theme-mode'));
    });
    els.fontSeg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-font]');
      if (b) setFont(b.getAttribute('data-font'));
    });
    els.widthSeg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-width]');
      if (b) setWidth(b.getAttribute('data-width'));
    });
    els.fontSizeRange.addEventListener('input', function () { setFontSize(Number(this.value)); });
    els.fontMinus.addEventListener('click', function () { setFontSize(settings.fontSize - 1); });
    els.fontPlus.addEventListener('click', function () { setFontSize(settings.fontSize + 1); });
    els.resetSettings.addEventListener('click', resetSettings);
    els.printBtn.addEventListener('click', printDocument);

    document.addEventListener('click', function (e) {
      if (!els.settingsPanel.hidden && !els.settingsPanel.contains(e.target) && !els.settingsBtn.contains(e.target)) {
        closeSettings();
      }
    });

    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', requestScrollUpdate, { passive: true });
    window.addEventListener('resize', function () {
      syncSidebarMode();
      requestScrollUpdate();
    });

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var handler = function () { if (settings.theme === 'auto') applyTheme(); };
      if (mq.addEventListener) mq.addEventListener('change', handler);
      else if (mq.addListener) mq.addListener(handler);
    }

    bindDragAndDrop();
    bindContentEvents();
  }

  function onKeyDown(e) {
    var mod = e.ctrlKey || e.metaKey;
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable);

    if (mod && (e.key === 'o' || e.key === 'O')) {
      e.preventDefault();
      openFile();
      return;
    }
    if (mod && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      openFind();
      return;
    }
    if (mod && (e.key === 'b' || e.key === 'B') && !typing) {
      e.preventDefault();
      toggleSidebar();
      return;
    }
    if (mod && (e.key === '=' || e.key === '+')) {
      e.preventDefault();
      setFontSize(settings.fontSize + 1);
      return;
    }
    if (mod && e.key === '-') {
      e.preventDefault();
      setFontSize(settings.fontSize - 1);
      return;
    }
    if (mod && e.key === '0') {
      e.preventDefault();
      setFontSize(DEFAULT_SETTINGS.fontSize);
      return;
    }
    if (mod && (e.key === 'p' || e.key === 'P')) {
      e.preventDefault();
      printDocument();
      return;
    }
    if (e.key === 'Escape') {
      if (!els.lightbox.hidden) { closeLightbox(); return; }
      if (!els.settingsPanel.hidden) { closeSettings(); return; }
      if (!els.findbar.hidden) { closeFind(); return; }
      if (document.body.classList.contains('sidebar-open')) closeMobileSidebar();
    }
  }

  /* ------------------------------------------------------------
     打开文件
     ------------------------------------------------------------ */

  function openFile() {
    if (isNative) {
      try {
        window.chrome.webview.postMessage('pick');
      } catch (e) { toast('无法打开文件选择窗口', 'error'); }
      return;
    }
    els.fileInput.value = '';
    els.fileInput.click();
  }

  function readLocalFile(file) {
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) {
      toast('这个文件太大了，读取可能会比较慢', 'error');
    }
    var reader = new FileReader();
    reader.onload = function () {
      var text = decodeBuffer(reader.result);
      openText(text, file.name, { baseUrl: '', path: '' });
    };
    reader.onerror = function () {
      toast('读取文件失败，请检查文件是否被占用', 'error');
    };
    reader.readAsArrayBuffer(file);
  }

  function decodeBuffer(buffer) {
    var bytes = new Uint8Array(buffer);
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return new TextDecoder('utf-8').decode(bytes.subarray(3));
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
      try { return new TextDecoder('gb18030').decode(bytes); }
      catch (e2) { return new TextDecoder('utf-8').decode(bytes); }
    }
  }

  function loadFromUrl(url, name, path) {
    var finalUrl;
    try { finalUrl = new URL(url, window.location.href); }
    catch (e) { toast('文件地址无效', 'error'); return; }

    fetch(finalUrl.href, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (buf) {
        var base = new URL('.', finalUrl.href).href;
        openText(decodeBuffer(buf), name || fileNameFromUrl(finalUrl), { baseUrl: base, path: path || '' });
      })
      .catch(function () {
        toast('无法打开这个文件，请拖入文件或重新选择', 'error');
      });
  }

  function fileNameFromUrl(url) {
    try {
      var name = decodeURIComponent(url.pathname.split('/').pop() || '文档.md');
      return name || '文档.md';
    } catch (e) { return '文档.md'; }
  }

  function openSample() {
    if (!window.SAMPLE_DOC) {
      toast('示例文档没有加载成功', 'error');
      return;
    }
    var base = new URL('sample.md', window.location.href).href;
    openText(window.SAMPLE_DOC.text, window.SAMPLE_DOC.name || '示例文档.md', {
      baseUrl: base,
      path: ''
    });
  }

  /* ------------------------------------------------------------
     渲染
     ------------------------------------------------------------ */

  function parseFrontMatter(raw) {
    var text = String(raw == null ? '' : raw);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    var match = text.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    if (!match) return { meta: {}, body: text };

    var meta = {};
    match[1].split(/\r?\n/).forEach(function (line) {
      if (!line || /^\s*#/.test(line)) return;
      var m = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (!m) return;
      var key = m[1].toLowerCase();
      var value = m[2].trim().replace(/^["']|["']$/g, '');
      if (/^\[.*\]$/.test(value)) {
        value = value.slice(1, -1).split(',').map(function (s) { return s.trim().replace(/^["']|["']$/g, ''); }).filter(Boolean);
      }
      meta[key] = value;
    });
    return { meta: meta, body: text.slice(match[0].length) };
  }

  function openText(text, name, opts) {
    opts = opts || {};
    var parsed;
    try {
      parsed = parseFrontMatter(text);
    } catch (e) {
      parsed = { meta: {}, body: String(text || '') };
    }

    state.fileName = name || '未命名.md';
    state.filePath = opts.path || '';
    state.baseUrl = opts.baseUrl || '';
    state.meta = parsed.meta || {};

    var html = '';
    try {
      html = window.marked.parse(parsed.body, { gfm: true, breaks: true });
    } catch (e) {
      html = '<pre>' + escapeHtml(parsed.body) + '</pre>';
      toast('这份文档的格式有些问题，已按纯文本显示', 'error');
    }

    var clean = window.DOMPurify.sanitize(html, {
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'button', 'textarea', 'select', 'option', 'video', 'audio', 'source', 'track'],
      FORBID_ATTR: ['srcdoc', 'formaction'],
      ALLOW_DATA_ATTR: false
    });

    els.content.innerHTML = clean;

    if (state.meta.title && !els.content.querySelector('h1')) {
      var h = document.createElement('h1');
      h.textContent = String(state.meta.title);
      els.content.insertBefore(h, els.content.firstChild);
    }

    var plain = (els.content.textContent || '').replace(/\s+/g, ' ').trim();
    var counts = countText(plain);

    postProcessDocument(counts);

    els.findbar.hidden = true;
    clearFindHighlights();
    els.empty.hidden = true;
    els.article.hidden = false;
    state.hasDoc = true;
    els.docChip.hidden = false;
    els.docChipName.textContent = state.fileName;
    els.docChipName.title = state.filePath || state.fileName;
    els.sidebarFile.textContent = state.fileName;
    els.sidebarFile.title = state.filePath || state.fileName;
    els.metaFile.textContent = state.fileName;
    els.metaFile.title = state.filePath || state.fileName;

    document.title = (state.title || stripExtension(state.fileName)) + ' · 墨读';

    closeSettings();
    closeLightbox();
    clearHash();
    window.scrollTo(0, 0);
    requestAnimationFrame(function () {
      updateScrollState();
      if (location.hash) scrollToHash(location.hash);
    });
  }

  function postProcessDocument(counts) {
    var content = els.content;

    /* 标题 id 与悬浮锚点 */
    var headings = [];
    var used = {};
    var docTitleText = '';
    $$('h1, h2, h3, h4, h5, h6', content).forEach(function (h, index) {
      var level = Number(h.tagName.charAt(1));
      var text = (h.textContent || '').trim();
      if (!text) return;
      if (level === 1 && !docTitleText) docTitleText = text;
      var base = slugify(text) || 'section';
      var id = base;
      if (used[id]) {
        used[base] += 1;
        id = base + '-' + used[base];
      } else {
        used[base] = 1;
      }
      h.id = id;

      var anchor = document.createElement('a');
      anchor.className = 'heading-anchor';
      anchor.href = '#' + id;
      anchor.setAttribute('aria-label', '复制此标题的链接');
      anchor.setAttribute('aria-hidden', 'true');
      anchor.setAttribute('tabindex', '-1');
      h.insertBefore(anchor, h.firstChild);

      headings.push({ el: h, id: id, level: level, text: text });
    });
    state.headings = headings;

    /* 标题文字 */
    var metaTitle = state.meta && state.meta.title ? String(state.meta.title) : '';
    state.title = docTitleText || metaTitle || stripExtension(state.fileName);
    els.sidebarTitle.textContent = state.title;
    els.sidebarTitle.title = state.title;

    /* 元信息与标签 */
    els.metaWords.textContent = formatNumber(counts.words) + ' ' + counts.unit;
    els.metaTime.textContent = '约 ' + counts.minutes + ' 分钟';
    els.statWords.textContent = formatNumber(counts.words);
    els.statTime.textContent = String(counts.minutes);

    var tags = normalizeTags(state.meta && (state.meta.tags || state.meta.tag));
    els.metaTags.innerHTML = '';
    tags.slice(0, 7).forEach(function (tag) {
      var span = document.createElement('span');
      span.className = 'meta-tag';
      span.textContent = tag;
      els.metaTags.appendChild(span);
    });
    els.metaTags.hidden = tags.length === 0;

    /* 大纲 */
    buildTOC(headings);

    /* 任务清单：兼容不同版本的 marked 输出 */
    $$('li > input[type="checkbox"]', content).forEach(function (box) {
      var li = box.parentElement;
      if (li && li.tagName === 'LI') li.classList.add('task-list-item');
    });

    /* 代码块、表格、图片 */
    enhanceCodeBlocks();
    wrapTables();
    resolveImages();
  }

  function countText(plain) {
    var cjk = (plain.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    var latin = (plain.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
    var words = cjk + latin;
    var minutes = Math.max(1, Math.ceil(cjk / 400 + latin / 220));
    return {
      words: words,
      minutes: minutes,
      unit: cjk >= latin * 2 ? '字' : '词'
    };
  }

  function slugify(text) {
    var slug = String(text).toLowerCase().trim();
    try {
      slug = slug.replace(/[^\p{L}\p{N}]+/gu, '-');
    } catch (e) {
      slug = slug.replace(/[^\w\u4e00-\u9fff]+/g, '-');
    }
    return slug.replace(/^-+|-+$/g, '').slice(0, 80);
  }

  function buildTOC(headings) {
    els.toc.innerHTML = '';
    els.tocCount.textContent = headings.length ? String(headings.length) : '';
    els.tocEmpty.hidden = headings.length > 0;

    var frag = document.createDocumentFragment();
    headings.forEach(function (h) {
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.className = 'lv' + Math.min(h.level, 4);
      a.textContent = h.text;
      a.title = h.text;
      a.setAttribute('data-id', h.id);
      a.addEventListener('click', function (e) {
        e.preventDefault();
        scrollToHeading(h.id);
        if (window.matchMedia('(max-width: 920px)').matches) closeMobileSidebar();
      });
      frag.appendChild(a);
    });
    els.toc.appendChild(frag);
    state.activeId = '';
  }

  function scrollToHeading(id) {
    var el = document.getElementById(id);
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.scrollY - 78;
    window.scrollTo({ top: top, behavior: 'smooth' });
    try { history.replaceState(null, '', '#' + id); } catch (e) {}
    setActiveHeading(id);
  }

  function scrollToHash(hash) {
    var id = hash.replace(/^#/, '');
    try { id = decodeURIComponent(id); } catch (e) {}
    var el = document.getElementById(id);
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.scrollY - 78;
    window.scrollTo({ top: top, behavior: 'auto' });
    setActiveHeading(id);
  }

  function clearHash() {
    try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
  }

  /* ------------------------------------------------------------
     内容增强
     ------------------------------------------------------------ */

  var LANG_LABELS = {
    js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript',
    jsx: 'JSX', tsx: 'TSX', html: 'HTML', xml: 'XML', css: 'CSS', scss: 'SCSS', less: 'Less',
    json: 'JSON', bash: 'Bash', sh: 'Shell', shell: 'Shell', zsh: 'Zsh', powershell: 'PowerShell',
    ps1: 'PowerShell', python: 'Python', py: 'Python', java: 'Java', c: 'C', cpp: 'C++',
    csharp: 'C#', cs: 'C#', go: 'Go', rust: 'Rust', rs: 'Rust', sql: 'SQL', yaml: 'YAML',
    yml: 'YAML', toml: 'TOML', ini: 'INI', markdown: 'Markdown', md: 'Markdown',
    diff: 'Diff', dockerfile: 'Dockerfile', makefile: 'Makefile', php: 'PHP', ruby: 'Ruby',
    swift: 'Swift', kotlin: 'Kotlin', lua: 'Lua', r: 'R', tex: 'TeX', graphql: 'GraphQL',
    plaintext: 'Text', text: 'Text', txt: 'Text'
  };

  function enhanceCodeBlocks() {
    $$('pre > code', els.content).forEach(function (code) {
      var pre = code.parentNode;
      if (!pre || pre.parentNode.classList.contains('code-block')) return;

      var langClass = '';
      Array.prototype.forEach.call(code.classList, function (c) {
        if (c.indexOf('language-') === 0) langClass = c.slice(9);
      });
      var lang = langClass;

      if (window.hljs) {
        var result = null;
        try {
          if (lang && window.hljs.getLanguage(lang)) {
            result = window.hljs.highlight(code.textContent, { language: lang, ignoreIllegals: true });
          } else if (!lang && code.textContent.length < 12000) {
            result = window.hljs.highlightAuto(code.textContent);
          }
        } catch (e) { result = null; }

        if (result) {
          code.innerHTML = result.value;
          code.classList.add('hljs');
          if (!lang && result.language) lang = result.language;
        }
      }

      var block = document.createElement('div');
      block.className = 'code-block';
      pre.parentNode.insertBefore(block, pre);

      var head = document.createElement('div');
      head.className = 'code-head';

      var langEl = document.createElement('span');
      langEl.className = 'code-lang';
      var label = LANG_LABELS[(lang || '').toLowerCase()] || (lang ? lang.toUpperCase() : 'CODE');
      langEl.textContent = label;

      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'code-copy';
      copy.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg><span>复制</span>';
      copy.addEventListener('click', function () {
        copyText(code.textContent).then(function (ok) {
          if (!ok) { toast('复制失败，请手动选择文本', 'error'); return; }
          copy.classList.add('copied');
          copy.querySelector('span').textContent = '已复制';
          setTimeout(function () {
            copy.classList.remove('copied');
            copy.querySelector('span').textContent = '复制';
          }, 1500);
        });
      });

      head.appendChild(langEl);
      head.appendChild(copy);
      block.appendChild(head);
      block.appendChild(pre);
    });
  }

  function wrapTables() {
    $$('table', els.content).forEach(function (table) {
      if (table.parentElement && table.parentElement.classList.contains('table-wrap')) return;
      var wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function resolveImages() {
    $$('img', els.content).forEach(function (img) {
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      var raw = img.getAttribute('src') || '';
      if (!raw) return;
      var isAbsolute = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(raw);
      if (!isAbsolute && state.baseUrl) {
        try { img.src = new URL(raw, state.baseUrl).href; } catch (e) {}
      }
      img.addEventListener('error', function () {
        img.classList.add('img-broken');
        img.title = '图片无法加载：' + raw;
      });
    });
  }

  function normalizeTags(tags) {
    if (!tags) return [];
    var list = Array.isArray(tags) ? tags : String(tags).split(/[,，]/);
    return list.map(function (t) { return String(t).trim().replace(/^#/, ''); }).filter(Boolean).slice(0, 12);
  }

  /* ------------------------------------------------------------
     滚动、大纲高亮
     ------------------------------------------------------------ */

  function requestScrollUpdate() {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(function () {
      scrollTicking = false;
      updateScrollState();
    });
  }

  function updateScrollState() {
    if (!state.hasDoc) {
      els.progress.style.transform = 'scaleX(0)';
      els.statProgress.textContent = '0%';
      return;
    }
    var scrollTop = window.scrollY || document.documentElement.scrollTop;
    var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var pct = Math.min(1, Math.max(0, scrollTop / max));
    els.progress.style.transform = 'scaleX(' + pct.toFixed(4) + ')';
    els.statProgress.textContent = Math.round(pct * 100) + '%';

    var active = state.headings.length ? state.headings[0].id : '';
    for (var i = 0; i < state.headings.length; i++) {
      var top = state.headings[i].el.getBoundingClientRect().top;
      if (top <= 112) active = state.headings[i].id;
      else break;
    }
    if (pct > 0.995 && state.headings.length) active = state.headings[state.headings.length - 1].id;
    setActiveHeading(active);
  }

  function setActiveHeading(id) {
    if (!id || id === state.activeId) return;
    state.activeId = id;
    var links = $$('a', els.toc);
    var activeLink = null;
    links.forEach(function (a) {
      var on = a.getAttribute('data-id') === id;
      a.classList.toggle('active', on);
      if (on) activeLink = a;
    });
    if (activeLink) {
      try { activeLink.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }
  }

  /* ------------------------------------------------------------
     查找
     ------------------------------------------------------------ */

  function openFind() {
    if (!state.hasDoc) {
      toast('先打开一份文档，再查找内容');
      return;
    }
    els.findbar.hidden = false;
    var selected = '';
    try {
      var sel = window.getSelection();
      if (sel && sel.rangeCount && els.content.contains(sel.anchorNode)) {
        selected = sel.toString().replace(/\s+/g, ' ').trim();
      }
    } catch (e) {}
    if (selected && selected.length <= 80) els.findInput.value = selected;
    els.findInput.focus();
    els.findInput.select();
    if (els.findInput.value.trim()) {
      state.find.index = -1;
      runFind(true);
    }
  }

  function closeFind() {
    els.findbar.hidden = true;
    clearFindHighlights();
    els.findCount.textContent = '0 / 0';
    state.find = { ranges: [], index: -1, query: '' };
    els.findInput.value = '';
  }

  function runFind(scrollToFirst) {
    var query = els.findInput.value.trim();
    state.find.query = query;
    state.find.ranges = [];
    state.find.index = -1;

    if (!query) {
      clearFindHighlights();
      els.findCount.textContent = '0 / 0';
      updateFindButtons();
      return;
    }

    var ranges = [];
    var walker = document.createTreeWalker(els.content, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest('.heading-anchor, script, style')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    var needle = query.toLocaleLowerCase();
    var node;
    while ((node = walker.nextNode())) {
      var hay = node.nodeValue.toLocaleLowerCase();
      var pos = 0;
      while (pos <= hay.length - needle.length) {
        var idx = hay.indexOf(needle, pos);
        if (idx === -1) break;
        var range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + query.length);
        ranges.push(range);
        pos = idx + Math.max(1, needle.length);
        if (ranges.length >= 600) break;
      }
      if (ranges.length >= 600) break;
    }

    state.find.ranges = ranges;
    if (!ranges.length) {
      clearFindHighlights();
      els.findCount.textContent = '0 / 0';
      updateFindButtons();
      return;
    }

    state.find.index = 0;
    applyFindHighlights();
    updateFindButtons();
    if (scrollToFirst) gotoMatch(0, false);
  }

  function applyFindHighlights() {
    var ranges = state.find.ranges;
    var idx = state.find.index;
    els.findCount.textContent = ranges.length ? (idx + 1) + ' / ' + ranges.length : '0 / 0';

    if (!(window.CSS && window.CSS.highlights && window.Highlight)) return;
    try {
      window.CSS.highlights.set('modu-find', new window.Highlight(ranges));
      if (idx >= 0 && ranges[idx]) {
        window.CSS.highlights.set('modu-find-active', new window.Highlight(ranges[idx]));
      } else {
        window.CSS.highlights.delete('modu-find-active');
      }
    } catch (e) {}
  }

  function clearFindHighlights() {
    if (window.CSS && window.CSS.highlights) {
      try {
        window.CSS.highlights.delete('modu-find');
        window.CSS.highlights.delete('modu-find-active');
      } catch (e) {}
    }
  }

  function gotoMatch(index, smooth) {
    var ranges = state.find.ranges;
    if (!ranges.length) return;
    var n = ranges.length;
    state.find.index = ((index % n) + n) % n;
    applyFindHighlights();
    updateFindButtons();

    var range = ranges[state.find.index];
    var rect;
    try { rect = range.getBoundingClientRect(); } catch (e) { return; }
    if (!rect || (!rect.width && !rect.height)) return;
    var top = rect.top + window.scrollY - Math.min(window.innerHeight * 0.38, 280);
    window.scrollTo({ top: Math.max(0, top), behavior: smooth === false ? 'auto' : 'smooth' });
  }

  function updateFindButtons() {
    var disabled = state.find.ranges.length === 0;
    els.findPrev.disabled = disabled;
    els.findNext.disabled = disabled;
  }

  /* ------------------------------------------------------------
     界面开关
     ------------------------------------------------------------ */

  function toggleSidebar() {
    if (window.matchMedia('(max-width: 920px)').matches) {
      var open = document.body.classList.toggle('sidebar-open');
      els.scrim.hidden = !open;
    } else {
      var collapsed = document.body.classList.toggle('sidebar-collapsed');
      try { localStorage.setItem(SIDEBAR_KEY, collapsed ? 'closed' : 'open'); } catch (e) {}
    }
  }

  function closeMobileSidebar() {
    document.body.classList.remove('sidebar-open');
    els.scrim.hidden = true;
  }

  function syncSidebarMode() {
    var mobile = window.matchMedia('(max-width: 920px)').matches;
    if (mobile) {
      document.body.classList.remove('sidebar-collapsed');
      document.body.classList.remove('sidebar-open');
      els.scrim.hidden = true;
    } else {
      document.body.classList.remove('sidebar-open');
      els.scrim.hidden = true;
      var closed = false;
      try { closed = localStorage.getItem(SIDEBAR_KEY) === 'closed'; } catch (e) {}
      document.body.classList.toggle('sidebar-collapsed', closed);
    }
  }

  function toggleSettings() {
    if (els.settingsPanel.hidden) {
      els.settingsPanel.hidden = false;
      els.findbar.hidden = true;
      clearFindHighlights();
    } else {
      closeSettings();
    }
  }

  function closeSettings() {
    els.settingsPanel.hidden = true;
  }

  function showEmpty() {
    state.hasDoc = false;
    state.fileName = '';
    state.baseUrl = '';
    state.title = '';
    state.headings = [];
    state.activeId = '';
    els.article.hidden = true;
    els.empty.hidden = false;
    els.docChip.hidden = true;
    els.sidebarTitle.textContent = '还没有打开文档';
    els.sidebarFile.textContent = '';
    els.toc.innerHTML = '';
    els.tocCount.textContent = '';
    els.tocEmpty.hidden = false;
    els.statWords.textContent = '0';
    els.statTime.textContent = '0';
    els.statProgress.textContent = '0%';
    els.progress.style.transform = 'scaleX(0)';
    els.content.innerHTML = '';
    els.findbar.hidden = true;
    clearFindHighlights();
    closeSettings();
    closeLightbox();
    clearHash();
    document.title = '墨读 · Markdown 阅读器';
    window.scrollTo(0, 0);
    closeMobileSidebar();
  }

  function printDocument() {
    closeSettings();
    if (isNative) {
      try { window.chrome.webview.postMessage('print'); return; } catch (e) {}
    }
    window.print();
  }

  function openLightbox(img) {
    if (!img || !img.src) return;
    els.lightboxImg.src = img.currentSrc || img.src;
    els.lightboxImg.alt = img.alt || '';
    els.lightbox.hidden = false;
  }

  function closeLightbox() {
    els.lightbox.hidden = true;
    els.lightboxImg.removeAttribute('src');
  }

  /* ------------------------------------------------------------
     内容交互与拖放
     ------------------------------------------------------------ */

  function bindContentEvents() {
    els.content.addEventListener('click', function (e) {
      var img = e.target.closest('img');
      if (img && !img.classList.contains('emoji')) {
        e.preventDefault();
        openLightbox(img);
        return;
      }
      var a = e.target.closest('a');
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (href.charAt(0) === '#') return;
      if (!state.baseUrl) return;
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) return;
      if (!/\.(md|markdown|mdown|mkd)(?:[?#].*)?$/i.test(href)) {
        e.preventDefault();
        toast('这个链接指向本地文件，阅读器暂不支持直接打开');
        return;
      }

      var url;
      try { url = new URL(href, state.baseUrl); } catch (err) { return; }
      e.preventDefault();
      loadFromUrl(url.href, fileNameFromUrl(url), '');
    });

    els.lightbox.addEventListener('click', closeLightbox);
    els.lightboxClose.addEventListener('click', function (e) {
      e.stopPropagation();
      closeLightbox();
    });

    els.findbar.addEventListener('click', function (e) { e.stopPropagation(); });
    els.settingsPanel.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  function bindDragAndDrop() {
    function hasFiles(e) {
      if (!e.dataTransfer) return false;
      var types = e.dataTransfer.types;
      if (!types) return false;
      return Array.prototype.indexOf.call(types, 'Files') !== -1;
    }

    window.addEventListener('dragenter', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth++;
      document.body.classList.add('dragging');
    });

    window.addEventListener('dragover', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!document.body.classList.contains('dragging')) document.body.classList.add('dragging');
    });

    window.addEventListener('dragleave', function (e) {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) document.body.classList.remove('dragging');
    });

    window.addEventListener('drop', function (e) {
      e.preventDefault();
      dragDepth = 0;
      document.body.classList.remove('dragging');
      var files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      if (files.length > 1) toast('一次只打开一份文档，已选择第一个文件');
      var file = files[0];
      if (!/\.(md|markdown|mdown|mkd|txt)$/i.test(file.name) && !/^text\//.test(file.type || '')) {
        toast('请拖入 Markdown 或纯文本文件', 'error');
        return;
      }
      readLocalFile(file);
    });
  }

  /* ------------------------------------------------------------
     原生外壳（WebView2）
     ------------------------------------------------------------ */

  function setupNativeBridge() {
    if (!isNative) return;
    try {
      window.chrome.webview.addEventListener('message', function (event) {
        var msg = event.data || {};
        if (typeof msg === 'string') {
          try { msg = JSON.parse(msg); } catch (e) { msg = {}; }
        }
        if (msg.type === 'file' && msg.url) {
          loadFromUrl(msg.url, msg.name || '文档.md', msg.path || '');
        } else if (msg.type === 'error') {
          toast(msg.message || '打开文件失败', 'error');
        }
      });
    } catch (e) {}
  }

  /* ------------------------------------------------------------
     工具函数
     ------------------------------------------------------------ */

  function setupSanitizer() {
    if (!window.DOMPurify) return;
    window.DOMPurify.addHook('afterSanitizeAttributes', function (node) {
      if (!node || !node.tagName) return;
      var tag = node.tagName.toUpperCase();
      if (tag === 'A') {
        var href = node.getAttribute('href') || '';
        if (/^(?:https?:|mailto:)/i.test(href)) {
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer');
        }
      } else if (tag === 'IMG') {
        node.setAttribute('loading', 'lazy');
        node.setAttribute('decoding', 'async');
      } else if (tag === 'INPUT') {
        if ((node.getAttribute('type') || '').toLowerCase() !== 'checkbox') {
          if (node.parentNode) node.parentNode.removeChild(node);
          return;
        }
        node.setAttribute('disabled', 'disabled');
      }
    });
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function toast(message, kind) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.toggle('error', kind === 'error');
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, 2600);
  }

  function stripExtension(name) {
    return String(name || '').replace(/\.[^.]+$/, '') || '未命名';
  }

  function formatNumber(n) {
    try { return Number(n).toLocaleString('zh-CN'); }
    catch (e) { return String(n); }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
})();
