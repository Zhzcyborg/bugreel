'use strict';

const $ = (id) => document.getElementById(id);
const IS_DEMO = new URLSearchParams(location.search).get('demo') === '1';
const HAS_CHROME =
  typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id && chrome.downloads);

const DB_NAME = 'bugreel';
const DB_VER = 1;

let S = null;
let BLOBS = {};
let VIDEO_BLOB = null;
let VIDEO_URL = null;
let AI_TEXT = '';
let AI_PROMPT = '';
let NET_VIEW = [];
let sessionList = [];
let demoShotCache = new Map();
let dbPromise = null;
let anno = { img: null, shapes: [], tool: 'rect', drawing: null, dragging: false };

// ---------------- IndexedDB ----------------

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function idbGet(store, key) {
  return openDb().then(
    (d) =>
      new Promise((resolve, reject) => {
        const req = d.transaction(store, 'readonly').objectStore(store).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

function idbGetAll(store) {
  return openDb().then(
    (d) =>
      new Promise((resolve, reject) => {
        const req = d.transaction(store, 'readonly').objectStore(store).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      }),
  );
}

// ---------------- 格式化 ----------------

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

const pad2 = (n) => String(n).padStart(2, '0');

function fmtDur(ms) {
  if (ms == null || isNaN(ms)) return '—';
  if (ms < 1000) return Math.round(ms) + ' ms';
  if (ms < 60000) return (ms / 1000).toFixed(2) + ' s';
  return Math.floor(ms / 60000) + 'm ' + Math.round((ms % 60000) / 1000) + 's';
}

function fmtT(ms) {
  ms = Math.max(0, Number(ms) || 0);
  const s = ms / 1000;
  if (s < 60) return '+' + s.toFixed(1) + 's';
  return '+' + Math.floor(s / 60) + ':' + pad2(Math.floor(s % 60));
}

function fmtBytes(n) {
  if (n == null || isNaN(n)) return '—';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

function fmtDateTime(iso) {
  const d = iso ? new Date(iso) : null;
  if (!d || isNaN(d.getTime())) return '—';
  return (
    d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
    ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds())
  );
}

function numSetting(v, def) {
  const n = Number(v);
  return isFinite(n) && n > 0 ? n : def;
}

function hostOf(url) {
  try { return new URL(url).hostname; } catch (e) { return ''; }
}

function pathOf(url) {
  try { const u = new URL(url); return u.pathname + (u.search || ''); } catch (e) { return url || ''; }
}

function shortSrc(url) {
  try { const u = new URL(url); const p = u.pathname.split('/'); return p[p.length - 1] || u.hostname; } catch (e) { return String(url || ''); }
}

function fmtShort(s) {
  const m = s.meta || {};
  const t = m.page ? (m.page.title || hostOf(m.page.url)) : '';
  return fmtDateTime(m.startedAt) + ' · ' + (t || '未命名');
}

function demoPlaceholderShot() {
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 400;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 640, 400);
  g.addColorStop(0, '#e0e7ff');
  g.addColorStop(1, '#f8fafc');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 640, 400);
  ctx.fillStyle = '#94a3b8'; ctx.font = '14px sans-serif';
  ctx.fillText('步骤截图', 24, 30);
  return cv.toDataURL('image/png');
}

// ---------------- 启动与加载 ----------------

async function boot() {
  bindEvents();
  const params = new URLSearchParams(location.search);
  const wantedId = params.get('id');
  const wantedTab = params.get('tab') || 'timeline';

  if (IS_DEMO) {
    if (!window.BUGREEL_DEMO) {
      $('pageTitle').textContent = '缺少演示数据';
      return;
    }
    S = window.BUGREEL_DEMO;
    $('sessionSelect').hidden = true;
    renderAll();
    activateTab(wantedTab);
    return;
  }

  let sessions = [];
  try {
    sessions = await idbGetAll('sessions');
  } catch (e) {
    sessions = [];
  }
  sessions.sort((a, b) => (Date.parse(b.meta && b.meta.stoppedAt) || 0) - (Date.parse(a.meta && a.meta.stoppedAt) || 0));
  sessionList = sessions;

  if (!sessions.length) {
    $('pageTitle').textContent = '暂无录制记录';
    $('pageUrl').textContent = '点击工具栏图标开始录制。';
    $('stepsList').innerHTML = '<li class="empty">暂无数据</li>';
    $('btnJson').disabled = true;
    $('btnHar').disabled = true;
    $('btnVideo').disabled = true;
    $('btnHtml').disabled = true;
    $('btnPrompt').disabled = true;
    $('btnPrompt2').disabled = true;
    $('cards').innerHTML = '';
    $('aiSummary').textContent = '';
    $('aiPrompt').value = '';
    activateTab(wantedTab);
    return;
  }

  const sel = $('sessionSelect');
  sel.hidden = false;
  sel.innerHTML = sessions
    .map((s) => '<option value="' + esc(s.id) + '">' + esc(fmtShort(s)) + '</option>')
    .join('');
  const cur = sessions.find((s) => s.id === wantedId) || sessions[0];
  sel.value = cur.id;
  await loadSession(cur);
  renderAll();
  activateTab(wantedTab);
}

async function loadSession(sess) {
  S = sess;
  BLOBS = {};
  VIDEO_BLOB = null;
  if (VIDEO_URL) { URL.revokeObjectURL(VIDEO_URL); VIDEO_URL = null; }
  const stepsArr = S.steps || [];
  for (const st of stepsArr) {
    if (!st.shot) continue;
    try {
      const v = await idbGet('blobs', S.id + ':' + st.shot);
      if (v) BLOBS[st.shot] = v;
    } catch (e) {}
  }
  try {
    const vb = await idbGet('blobs', 'video:' + S.id);
    if (vb) VIDEO_BLOB = vb;
  } catch (e) {}
  try {
    history.replaceState(null, '', location.pathname + '?id=' + encodeURIComponent(S.id));
  } catch (e) {}
}

async function switchSession(id) {
  if (IS_DEMO) return;
  const s = sessionList.find((x) => x.id === id);
  if (!s) return;
  await loadSession(s);
  renderAll();
  activateTab('timeline');
}

// ---------------- 渲染：头部 / 卡片 ----------------

function renderHero() {
  const m = S.meta || {};
  const page = m.page || {};
  $('pageTitle').textContent = page.title || page.url || '未命名页面';
  $('pageUrl').textContent = page.url || '';
  const parts = ['录制 ' + fmtDur(m.durationMs), (S.steps || []).length + ' 步'];
  if (m.video && m.video.available) parts.push('含录屏');
  if (m.interrupted) parts.push('录制中断');
  $('heroMeta').textContent = parts.join(' · ');
}

function renderCards() {
  const c = (S.summary && S.summary.counts) || {};
  const net = S.network || [];
  const timed = net.filter((r) => typeof r.durationMs === 'number');
  const slowest = timed.length ? Math.max.apply(null, timed.map((r) => r.durationMs)) : null;
  const errors = (c.httpErrors || 0) + (c.failedRequests || 0);
  const reports = (c.consoleErrors || 0) + (c.exceptions || 0);
  const cards = [
    { num: c.requests != null ? c.requests : net.length, lbl: '请求' },
    { num: fmtDur(slowest), lbl: '最慢请求' },
    { num: errors, lbl: '失败请求', cls: errors ? 'red' : '' },
    { num: reports, lbl: '报错', cls: reports ? 'red' : '' },
  ];
  $('cards').innerHTML = cards
    .map(
      (k) =>
        '<div class="card"><div class="num ' + (k.cls || '') + '">' + esc(k.num) + '</div><div class="lbl">' + esc(k.lbl) + '</div></div>',
    )
    .join('');
}

// ---------------- 渲染：时间线 ----------------

function iconFor(type) {
  if (type === 'start') return '▶';
  if (type === 'stop') return '■';
  if (type === 'click') return '●';
  if (type === 'input') return '✎';
  if (type === 'navigate') return '→';
  return '•';
}

function stepSub(st) {
  const parts = [];
  if (st.selector) parts.push('<span class="sel-tag">' + esc(st.selector) + '</span>');
  if (st.type === 'navigate' && st.url) parts.push(esc(st.url));
  if (st.shotError) parts.push('截图失败：' + esc(st.shotError));
  return parts.join(' · ');
}

function demoShot(st) {
  const key = st.seq;
  if (demoShotCache.has(key)) return demoShotCache.get(key);
  const w = 640, h = 400;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#eef0f5'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#dfe2ea'; ctx.fillRect(0, 0, w, 32);
  ['#f87171', '#fbbf24', '#34d399'].forEach((c, i) => {
    ctx.beginPath(); ctx.arc(18 + i * 15, 16, 4.5, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill();
  });
  ctx.fillStyle = '#ffffff'; ctx.fillRect(58, 7, 500, 18);
  ctx.fillStyle = '#9aa1ad'; ctx.font = '11px sans-serif';
  ctx.fillText('ops.example.com/#/value/segment/high', 66, 20);
  const g = ctx.createLinearGradient(0, 32, w, h);
  g.addColorStop(0, '#eef2ff'); g.addColorStop(1, '#f8fafc');
  ctx.fillStyle = g; ctx.fillRect(0, 32, w, h - 32);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(0, 32, 92, h - 32);
  ctx.fillStyle = '#c7d2fe'; ctx.fillRect(12, 50, 68, 13);
  ctx.fillStyle = '#e2e8f0';
  for (let i = 0; i < 6; i++) ctx.fillRect(12, 78 + i * 22, 56, 7);
  ctx.fillStyle = '#1e293b'; ctx.font = '600 15px sans-serif';
  ctx.fillText('高价值客群 · 客户明细', 108, 62);
  for (let i = 0; i < 4; i++) {
    const x = 108 + i * 124;
    ctx.fillStyle = '#fff'; ctx.fillRect(x, 78, 112, 44);
    ctx.strokeStyle = '#e2e8f0'; ctx.strokeRect(x, 78, 112, 44);
    ctx.fillStyle = '#6366f1'; ctx.fillRect(x + 10, 89, 36, 8);
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(x + 10, 104, 68, 7);
  }
  ctx.fillStyle = '#fff'; ctx.fillRect(108, 138, 514, 240);
  ctx.strokeStyle = '#e2e8f0'; ctx.strokeRect(108, 138, 514, 240);
  ctx.fillStyle = '#eef2f7'; ctx.fillRect(108, 138, 514, 24);
  for (let r = 0; r < 6; r++) {
    if (r === 2) { ctx.fillStyle = '#eef2ff'; ctx.fillRect(109, 163 + r * 30, 512, 29); }
    ctx.fillStyle = '#cbd5e1';
    for (let c2 = 0; c2 < 4; c2++) ctx.fillRect(120 + c2 * 122, 174 + r * 30, 52 + ((c2 * 17) % 30), 7);
  }
  if (st.type === 'click') {
    const cx = 438, cy = 292;
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fillStyle = '#ef4444'; ctx.fill();
  }
  const label = (st.label || '').slice(0, 42);
  ctx.fillStyle = 'rgba(15,23,42,0.82)';
  ctx.fillRect(12, h - 38, Math.min(610, 24 + label.length * 12), 26);
  ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif';
  ctx.fillText(label, 22, h - 21);
  const url = cv.toDataURL('image/jpeg', 0.72);
  demoShotCache.set(key, url);
  return url;
}

function renderTimeline() {
  const videoPanel = $('videoPanel');
  const videoEl = $('videoEl');
  if (VIDEO_BLOB) {
    videoPanel.classList.remove('hidden');
    if (!VIDEO_URL) VIDEO_URL = URL.createObjectURL(VIDEO_BLOB);
    videoEl.src = VIDEO_URL;
    $('videoMeta').textContent = '';
  } else if (!IS_DEMO && S.meta && S.meta.video && S.meta.video.available) {
    videoPanel.classList.remove('hidden');
    videoEl.removeAttribute('src');
    $('videoMeta').textContent = '视频数据缺失';
  } else {
    videoPanel.classList.add('hidden');
  }

  const steps = S.steps || [];
  const html = steps
    .map((st) => {
      let shot = st.shot ? BLOBS[st.shot] : null;
      if (!shot && IS_DEMO && ['click', 'input', 'navigate'].indexOf(st.type) >= 0) shot = demoShot(st);
      const shotHtml = shot
        ? '<img class="step-shot" src="' + shot + '" data-shot="' + esc(st.shot || '') + '" alt="步骤截图" />'
        : '';
      const sub = stepSub(st);
      return (
        '<li class="step type-' + esc(st.type || '') + '">' +
        '<span class="step-time">' + esc(fmtT(st.t || 0)) + '</span>' +
        '<span class="step-dot">' + iconFor(st.type) + '</span>' +
        '<div class="step-body"><div class="step-label">' + esc(st.label || st.type || '') + '</div>' +
        (sub ? '<div class="step-sub">' + sub + '</div>' : '') +
        '</div>' + shotHtml + '</li>'
      );
    })
    .join('');
  $('stepsList').innerHTML = html || '<li class="empty">没有步骤记录</li>';
}

// ---------------- 渲染：网络 ----------------

function statusClass(r) {
  if (r.failed) return 'sfail';
  if (r.status == null) return 's3';
  return 's' + Math.floor(r.status / 100);
}

function renderNetwork() {
  const net = S.network || [];
  const q = ($('netSearch').value || '').trim().toLowerCase();
  const problems = $('netProblems').checked;
  const slow = $('netSlow').checked;

  let view = net.filter((r) => {
    if (problems && !(r.failed || (r.status != null && r.status >= 400))) return false;
    if (!q) return true;
    const hay = [
      r.url,
      r.method,
      r.status,
      r.type,
      r.failed,
      r.initiator && r.initiator.stack,
      r.initiator && r.initiator.topFunction,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.indexOf(q) >= 0;
  });
  if (slow) view = view.slice().sort((a, b) => (b.durationMs || 0) - (a.durationMs || 0));

  NET_VIEW = view;
  $('netCount').textContent = view.length === net.length ? net.length + ' 条' : view.length + ' / ' + net.length + ' 条';
  $('tabCntNet').textContent = net.length;

  const slowMs = numSetting(S.meta && S.meta.options && S.meta.options.slowMs, 1500);
  const rows = view
    .map((r, i) => {
      const d = typeof r.durationMs === 'number' ? r.durationMs : null;
      const dCls = d == null ? '' : d >= slowMs ? 'slow' : '';
      const statusText = r.failed ? 'FAIL' : r.status != null ? r.status : '—';
      return (
        '<tr class="net-row" data-i="' + i + '">' +
        '<td class="mono muted">' + esc(fmtT(r.t || 0)) + '</td>' +
        '<td><b>' + esc(r.method || '') + '</b></td>' +
        '<td><span class="status ' + statusClass(r) + '">' + esc(statusText) + '</span></td>' +
        '<td class="url-cell" title="' + esc(r.url || '') + '">' + esc(r.url || '') + '</td>' +
        '<td><span class="dur ' + dCls + '">' + esc(fmtDur(d)) + '</span></td>' +
        '<td class="dur muted">' + esc(fmtBytes(r.size)) + '</td>' +
        '</tr>' +
        '<tr class="net-detail hidden" data-detail="' + i + '"><td colspan="6"></td></tr>'
      );
    })
    .join('');
  $('netBody').innerHTML = rows || '<tr><td colspan="6" class="empty">没有匹配的请求</td></tr>';
}

function jsonBlock(obj) {
  try {
    return JSON.stringify(obj, null, 2);
  } catch (e) {
    return String(obj);
  }
}

function prettyBody(preview) {
  if (!preview) return null;
  if (preview.binary) return '[二进制内容，约 ' + fmtBytes(preview.approxBytes) + ']';
  let b = preview.body || '';
  const trimmed = b.trim();
  if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') {
    try { b = JSON.stringify(JSON.parse(trimmed), null, 2); } catch (e) {}
  }
  return b + (preview.truncated ? '\n…[已截断]' : '');
}

function timingHtml(r) {
  const t = r.timing || {};
  const rows = [
    ['DNS', t.dnsMs, ''],
    ['连接', t.connectMs, ''],
    ['SSL', t.sslMs, ''],
    ['发送', t.sendMs, ''],
    ['TTFB', t.ttfbMs, 't-ttfb'],
    ['下载', t.downloadMs, 't-download'],
  ].filter((x) => typeof x[1] === 'number');
  if (!rows.length) return '';
  const max = Math.max.apply(null, rows.map((x) => x[1]).concat([1]));
  return (
    '<div class="detail-title" style="margin:10px 0 4px">耗时分解</div>' +
    '<div class="timing-bars">' +
    rows
      .map(
        (x) =>
          '<span>' + x[0] + '</span><span class="bar-track"><span class="bar-fill ' + x[2] + '" style="display:block;width:' +
          Math.max(2, Math.round((x[1] / max) * 100)) + '%"></span></span><span class="n">' + Math.round(x[1]) + ' ms</span>',
      )
      .join('') +
    '</div>'
  );
}

function netDetailHtml(r) {
  const left = [];
  left.push(
    '<div class="detail-title">请求</div><div class="req-line">' +
      esc(r.method + ' ' + r.url) +
      (r.failed ? ' → ' + esc(r.failed) : r.status != null ? ' → ' + r.status + ' ' + esc(r.statusText || '') : '') +
      '</div>',
  );
  if (r.initiator) {
    left.push(
      '<div class="detail-title" style="margin-top:8px">发起位置</div><div class="file-line">' +
        esc(r.initiator.stack || r.initiator.url || r.initiator.type || '') +
        '</div>',
    );
  }
  if (r.timing) left.push(timingHtml(r));
  if (r.postData) {
    left.push('<div class="detail-title" style="margin:10px 0 4px">请求体</div><pre class="blk">' + esc(r.postData) + '</pre>');
  }
  const rb = prettyBody(r.responsePreview);
  if (rb != null) {
    left.push('<div class="detail-title" style="margin:10px 0 4px">响应预览</div><pre class="blk">' + esc(rb) + '</pre>');
  }

  const right = [];
  if (r.requestHeaders) {
    right.push('<div class="detail-title">请求头</div><pre class="blk">' + esc(jsonBlock(r.requestHeaders)) + '</pre>');
  }
  if (r.responseHeaders) {
    right.push(
      '<div class="detail-title" style="margin-top:10px">响应头</div><pre class="blk">' + esc(jsonBlock(r.responseHeaders)) + '</pre>',
    );
  }
  if (!left.length && !right.length) return '<div class="muted">无更多详情</div>';
  return (
    '<div class="detail-grid"><div>' + left.join('') + '</div><div>' + right.join('') + '</div></div>'
  );
}

// ---------------- 渲染：控制台 / 问题 / 性能 ----------------

function renderConsole() {
  const items = S.console || [];
  const f = $('conFilter').value;
  const view = items.filter((c) => {
    if (f === 'all') return true;
    if (f === 'log') return ['log', 'info', 'debug'].indexOf(c.level) >= 0;
    return c.level === f;
  });
  $('conCount').textContent = view.length === items.length ? items.length + ' 条' : view.length + ' / ' + items.length + ' 条';
  $('tabCntCon').textContent = items.length;
  $('tabCntCon').className = 'cnt' + (items.some((c) => c.level === 'error') ? ' bad' : '');
  $('consoleList').innerHTML =
    view
      .map(
        (c) =>
          '<div class="log-row">' +
          '<span class="log-t">' + esc(fmtT(c.t || 0)) + '</span>' +
          '<span class="log-lv ' + esc(c.level || 'log') + '">' + esc(c.level || 'log') + '</span>' +
          '<span class="log-text">' + esc(c.text || '') + '</span>' +
          (c.url
            ? '<span class="log-src" title="' + esc(c.url + (c.line ? ':' + c.line : '')) + '">' +
              esc(shortSrc(c.url)) + (c.line ? ':' + c.line : '') +
              '</span>'
            : '') +
          '</div>',
      )
      .join('') || '<div class="empty">没有 console 输出</div>';
}

function issueGroup(title, inner) {
  return '<div class="issue-group"><h3 class="issue-title">' + esc(title) + '</h3>' + inner + '</div>';
}

function renderIssues() {
  const net = S.network || [];
  const failed = net.filter((r) => r.failed || (r.status != null && r.status >= 400));
  const conErr = (S.console || []).filter((c) => c.level === 'error');
  const exc = S.exceptions || [];
  const vio = (S.logs || []).filter((l) => l.source === 'violation' || l.source === 'rendering');
  const total = failed.length + conErr.length + exc.length + vio.length;

  $('tabCntIss').textContent = total;
  $('tabCntIss').className = 'cnt' + (total ? ' bad' : '');

  if (!total) {
    $('issuesList').innerHTML = '<div class="panel"><div class="empty">没有发现问题</div></div>';
    return;
  }
  const groups = [];
  if (failed.length) {
    groups.push(
      issueGroup(
        '报错请求 · ' + failed.length,
        failed
          .map(
            (r) =>
              '<div class="issue-card"><div class="t1">' + esc(r.method + ' ' + r.url) + ' → ' +
              esc(r.failed || r.status) + ' · ' + esc(fmtDur(r.durationMs)) + '</div><div class="t2">' +
              esc(r.initiator ? r.initiator.stack || r.initiator.url || '' : '') + '</div></div>',
          )
          .join(''),
      ),
    );
  }
  if (conErr.length) {
    groups.push(
      issueGroup(
        'Console 错误 · ' + conErr.length,
        conErr
          .map(
            (c) =>
              '<div class="issue-card"><div class="t1">' + esc(c.text) + '</div><div class="t2">' +
              esc((c.url || '') + (c.line ? ':' + c.line : '')) + '</div></div>',
          )
          .join(''),
      ),
    );
  }
  if (exc.length) {
    groups.push(
      issueGroup(
        '未捕获异常 · ' + exc.length,
        exc
          .map(
            (x) =>
              '<div class="issue-card"><div class="t1">' + esc(x.message || x.text) + '</div><div class="t2">' +
              esc((x.url || '') + (x.line ? ':' + x.line : '')) + '</div></div>',
          )
          .join(''),
      ),
    );
  }
  if (vio.length) {
    groups.push(
      issueGroup(
        '浏览器告警 · ' + vio.length,
        vio
          .map(
            (l) =>
              '<div class="issue-card warn"><div class="t1">' + esc(l.text) + '</div><div class="t2">' +
              esc((l.url || '') + (l.line ? ':' + l.line : '')) + '</div></div>',
          )
          .join(''),
      ),
    );
  }
  $('issuesList').innerHTML = groups.join('');
}

function renderPerf() {
  const p = S.perf || {};
  if (!p.enabled) {
    $('perfPane').innerHTML = '<div class="panel"><div class="empty">本次录制未开启性能采集</div></div>';
    return;
  }
  const lcp = p.lcp && p.lcp.length ? p.lcp[p.lcp.length - 1] : null;
  const events = (p.events || []).slice().sort((a, b) => (b.dur || 0) - (a.dur || 0));
  const inp = events[0] || null;
  const tasks = (p.longtasks || []).slice().sort((a, b) => (b.dur || 0) - (a.dur || 0));
  const loaf = (p.loaf || []).slice().sort((a, b) => (b.dur || 0) - (a.dur || 0));
  const shifts = (p.shifts || []).slice().sort((a, b) => (b.value || 0) - (a.value || 0));

  const perfCards = [
    ['LCP', lcp ? Math.round(lcp.start) + ' ms' : '—', lcp ? (lcp.element || '') : ''],
    ['CLS', (p.cls || 0).toFixed(3), shifts.length ? shifts.length + ' 次偏移' : ''],
    ['INP', inp ? Math.round(inp.dur) + ' ms' : '—', inp ? (inp.target || '') : ''],
    ['长任务', (p.longtasks || []).length + ' 个', tasks[0] ? '最长 ' + Math.round(tasks[0].dur) + ' ms' : ''],
  ];

  let html =
    '<div class="panel"><div class="panel-head">核心指标</div><div class="perf-grid">' +
    perfCards
      .map(
        (x) =>
          '<div class="perf-card"><div class="v">' + esc(x[1]) + '</div><div class="k">' + esc(x[0]) + '</div><div class="x">' + esc(x[2]) + '</div></div>',
      )
      .join('') +
    '</div></div>';

  if (loaf.length) {
    html +=
      '<div class="panel"><div class="panel-head">长动画帧</div><div class="perf-list">' +
      loaf
        .slice(0, 8)
        .map(
          (l, i) =>
            '<div class="perf-item"><div class="h"><span>' + Math.round(l.dur) + ' ms · 阻塞 ' +
            Math.round(l.blocking || 0) + ' ms</span><span class="muted">+' + Math.round(l.start) + ' ms</span></div>' +
            ((l.scripts || [])
              .map(
                (s) =>
                  '<div class="scripts">' + esc((s.url || '') + (s.fn ? ' · ' + s.fn : '')) +
                  (s.invoker ? ' ← ' + esc(s.invoker) : '') + ' · ' + Math.round(s.dur) + ' ms' +
                  (s.forcedLayout ? ' · 重排 ' + Math.round(s.forcedLayout) + ' ms' : '') + '</div>',
              )
              .join('') || '<div class="scripts">无脚本</div>') +
            '</div>',
        )
        .join('') +
      '</div></div>';
  } else if (tasks.length) {
    html +=
      '<div class="panel"><div class="panel-head">长任务</div><div class="perf-list">' +
      tasks
        .slice(0, 10)
        .map(
          (t) =>
            '<div class="perf-item"><div class="h"><span>' + Math.round(t.dur) + ' ms</span><span class="muted">+' + Math.round(t.start) + ' ms</span></div></div>',
        )
        .join('') +
      '</div></div>';
  }

  if (shifts.length) {
    html +=
      '<div class="panel"><div class="panel-head">布局偏移</div><div class="perf-list">' +
      shifts
        .slice(0, 8)
        .map(
          (s) =>
            '<div class="perf-item"><div class="h"><span>分数 ' + (s.value || 0).toFixed(4) + '</span><span class="muted">+' +
            Math.round(s.start) + ' ms' + (s.hadRecentInput ? ' · 用户输入后' : '') + '</span></div>' +
            ((s.sources || [])
              .map((x) => '<div class="scripts">' + esc(x.node || '未知节点') + ' · ' + esc(JSON.stringify(x.from)) + ' → ' + esc(JSON.stringify(x.to)) + '</div>')
              .join('') || '') +
            '</div>',
        )
        .join('') +
      '</div></div>';
  }

  if (events.length) {
    html +=
      '<div class="panel"><div class="panel-head">慢交互</div><div class="perf-list">' +
      events
        .slice(0, 8)
        .map(
          (e) =>
            '<div class="perf-item"><div class="h"><span>' + Math.round(e.dur) + ' ms · ' + esc(e.name || '') + (e.target ? ' · ' + esc(e.target) : '') +
            '</span><span class="muted">+' + Math.round(e.start) + ' ms</span></div></div>',
        )
        .join('') +
      '</div></div>';
  }

  $('perfPane').innerHTML = html;
}

// ---------------- 渲染：AI 摘要与提示词 ----------------

function suggestTitle(s) {
  const pageTitle = (s.meta && s.meta.page && s.meta.page.title) || '';
  const sm = s.summary || {};
  const f = (sm.failedRequests || [])[0];
  if (f) {
    return f.method + ' ' + pathOf(f.url) + ' ' + (f.failed ? '请求失败（' + f.failed + '）' : '返回 ' + f.status) + (pageTitle ? ' · ' + pageTitle : '');
  }
  const slow = (sm.slowestRequests || [])[0];
  const slowMs = numSetting(s.meta && s.meta.options && s.meta.options.slowMs, 1500);
  if (slow && slow.durationMs >= slowMs) {
    return slow.method + ' ' + pathOf(slow.url) + ' 耗时 ' + fmtDur(slow.durationMs) + (pageTitle ? ' · ' + pageTitle : '');
  }
  return (pageTitle || hostOf(s.meta && s.meta.page && s.meta.page.url) || '页面') + ' 测试录制';
}

function buildAiText(s) {
  const c = (s.summary && s.summary.counts) || {};
  const sm = s.summary || {};
  const perf = s.perf || {};
  const slowMs = numSetting(s.meta && s.meta.options && s.meta.options.slowMs, 1500);
  const lines = [];
  lines.push('标题建议：' + suggestTitle(s));
  lines.push('');
  lines.push('概述：');
  let perfLine = '';
  if (perf.enabled) {
    const lcp = perf.lcp && perf.lcp.length ? perf.lcp[perf.lcp.length - 1] : null;
    const tasks = (perf.longtasks || []).slice().sort((a, b) => (b.dur || 0) - (a.dur || 0));
    const loaf = (perf.loaf || []).slice().sort((a, b) => (b.dur || 0) - (a.dur || 0));
    perfLine = '；LCP ' + (lcp ? Math.round(lcp.start) + 'ms' : '—') + '，CLS ' + (perf.cls || 0).toFixed(3) +
      '，长任务 ' + (perf.longtasks || []).length + ' 个' + (tasks[0] ? '（最长 ' + Math.round(tasks[0].dur) + 'ms）' : '') +
      (loaf[0] ? '，最长动画帧 ' + Math.round(loaf[0].dur) + 'ms（阻塞 ' + Math.round(loaf[0].blocking || 0) + 'ms）' : '');
  }
  lines.push(
    '录制 ' + fmtDur(s.meta && s.meta.durationMs) + '，' + (c.steps || 0) + ' 个步骤，' + (c.requests || 0) +
    ' 个请求（失败 ' + (c.failedRequests || 0) + ' / HTTP 错误 ' + (c.httpErrors || 0) + '，慢请求 ' + (c.slowRequests || 0) + ' 个 ≥' + slowMs + 'ms），' +
    (c.consoleErrors || 0) + ' 条 console error，' + (c.exceptions || 0) + ' 个未捕获异常' + perfLine + '。',
  );

  lines.push('');
  lines.push('复现步骤：');
  (s.steps || []).forEach((st, i) => {
    lines.push('  ' + (i + 1) + '. [' + fmtT(st.t || 0) + '] ' + (st.label || st.type || '') + (st.selector ? '  selector: ' + st.selector : ''));
  });

  lines.push('');
  lines.push('关键问题：');
  const failed = (sm.failedRequests || []).slice(0, 5);
  failed.forEach((r) => {
    lines.push('  - 报错请求 ' + r.method + ' ' + r.url + ' → ' + (r.failed || r.status) + '（' + fmtDur(r.durationMs) + '）' + (r.initiator ? ' 发起于 ' + r.initiator : ''));
  });
  const slow = (sm.slowRequests || (sm.slowestRequests || []).filter((r) => r.durationMs >= slowMs)).slice(0, 5);
  if (!slow.length) lines.push('  - 无慢请求（阈值 ' + slowMs + 'ms）');
  slow.forEach((r, i) => {
    lines.push('  - 慢请求 #' + (i + 1) + '（≥' + slowMs + 'ms） ' + r.method + ' ' + r.url + ' ' + fmtDur(r.durationMs) +
      (r.ttfbMs != null ? '（TTFB ' + Math.round(r.ttfbMs) + 'ms）' : '') + (r.initiator ? ' 发起于 ' + r.initiator : ''));
  });
  (sm.topConsoleErrors || []).slice(0, 5).forEach((e) => {
    lines.push('  - console error: ' + (e.text || '').slice(0, 160) + (e.url ? ' @ ' + e.url + (e.line ? ':' + e.line : '') : ''));
  });
  (sm.exceptions || []).slice(0, 3).forEach((x) => {
    lines.push('  - 未捕获异常: ' + ((x.message || x.text || '').split('\n')[0]).slice(0, 160) + (x.url ? ' @ ' + x.url + (x.line ? ':' + x.line : '') : ''));
  });
  ((s.perf && s.perf.loaf) || [])
    .slice()
    .sort((a, b) => (b.dur || 0) - (a.dur || 0))
    .slice(0, 3)
    .forEach((l) => {
      const sc = (l.scripts || [])[0];
      lines.push('  - 渲染卡顿：长动画帧 ' + Math.round(l.dur) + 'ms，阻塞 ' + Math.round(l.blocking || 0) + 'ms' +
        (sc ? '，脚本 ' + (sc.url || '') + ' : ' + (sc.fn || '?') + '（执行 ' + Math.round(sc.dur) + 'ms' + (sc.forcedLayout ? '，强制重排 ' + Math.round(sc.forcedLayout) + 'ms' : '') + '）' : ''));
    });
  return lines.join('\n');
}

function buildPrompt(s) {
  const filename = (s.meta && s.meta.filename) || 'bugreel-session.json';
  const slowMs = numSetting(s.meta && s.meta.options && s.meta.options.slowMs, 1500);
  return [
    '我在浏览器里用 BugReel 录制了一次前端测试，数据文件：' + filename + '（随报告一起导出，或从报告页「下载 JSON」获得）。',
    '',
    '录制摘要：',
    buildAiText(s),
    '',
    '请读取 JSON 文件并逐项分析（给出文件名 + 行号定位）：',
    '1. 慢请求（阈值 ≥' + slowMs + 'ms）及根因：看 timing（dns/connect/send/ttfb/download）判断是后端慢还是前端/网络慢，结合 initiator.stack 定位发起脚本，指出重复请求。',
    '2. 失败请求（4xx/5xx/failed）与关联的 console 报错、未捕获异常，定位到具体 JS 位置。',
    '3. 渲染问题：longtasks、LoAF（scripts 里的 url / fn / forcedLayout）、layout-shift、LCP / CLS / INP，指出卡在哪个脚本或哪次强制重排。',
    '4. 按影响排优先级，给出修复方案和验证方式。',
  ].join('\n');
}

function renderAi() {
  AI_TEXT = buildAiText(S);
  AI_PROMPT = buildPrompt(S);
  $('aiSummary').textContent = AI_TEXT;
  $('aiPrompt').value = AI_PROMPT;
}

function renderAll() {
  renderHero();
  renderCards();
  renderTimeline();
  renderNetwork();
  renderConsole();
  renderIssues();
  renderPerf();
  renderAi();
}

// ---------------- 标签页 ----------------

function activateTab(name) {
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.pane').forEach((p) => p.classList.add('hidden'));
  const pane = $('pane-' + name);
  if (pane) pane.classList.remove('hidden');
  if (!IS_DEMO) {
    try {
      const url = new URL(location.href);
      url.searchParams.set('tab', name);
      history.replaceState(null, '', url.toString());
    } catch (e) {}
  }
}

// ---------------- 下载与导出 ----------------

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 2200);
}

const baseName = () => ((S && S.meta && S.meta.filename) || 'bugreel-report').replace(/\.json$/i, '');

async function triggerDownload(url, filename) {
  if (HAS_CHROME) {
    try {
      await chrome.downloads.download({ url, filename, saveAs: false });
      return;
    } catch (e) {}
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  toast('已开始下载 ' + filename);
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

function downloadText(text, filename, mime) {
  downloadBlob(new Blob([text], { type: mime || 'application/json;charset=utf-8' }), filename);
}

function exportJson() {
  if (!S) return;
  downloadText(JSON.stringify(S, null, 2), baseName() + '.json');
}

function exportHar() {
  if (!S || !window.BugReelHar) return;
  downloadText(JSON.stringify(window.BugReelHar.toHar(S), null, 2), baseName() + '.har');
}

function exportVideo() {
  if (!VIDEO_BLOB) {
    toast('本次录制没有录屏数据');
    return;
  }
  downloadBlob(VIDEO_BLOB, baseName() + '.webm');
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function buildStandaloneHtml(s, shots, videoTag) {
  const m = s.meta || {};
  const sm = s.summary || {};
  const c = sm.counts || {};
  const pageTitle = (m.page && m.page.title) || 'BugReel 报告';
  const net = s.network || [];

  const stepsHtml = (s.steps || [])
    .map((st) => {
      const shot = st.shot && shots[st.shot] ? '<br/><img src="' + shots[st.shot] + '" style="max-width:560px;border:1px solid #ddd;border-radius:6px;margin-top:6px"/>' : '';
      return '<li><b>' + esc(fmtT(st.t || 0)) + '</b> ' + esc(st.label || st.type || '') + (st.selector ? ' <code>' + esc(st.selector) + '</code>' : '') + shot + '</li>';
    })
    .join('');

  const netHtml = net
    .map(
      (r) =>
        '<tr><td>' + esc(fmtT(r.t || 0)) + '</td><td>' + esc(r.method || '') + '</td><td>' +
        esc(r.failed ? 'FAIL ' + r.failed : r.status != null ? String(r.status) : '—') + '</td><td style="word-break:break-all">' +
        esc(r.url || '') + '</td><td>' + esc(fmtDur(r.durationMs)) + '</td><td style="font-size:12px;color:#6b7280">' +
        esc(r.initiator ? r.initiator.stack || r.initiator.url || '' : '') + '</td></tr>',
    )
    .join('');

  const conHtml = (s.console || [])
    .map((x) => '<li>[' + esc(x.level || 'log') + '] ' + esc(x.text || '') + (x.url ? ' <code>' + esc(x.url + (x.line ? ':' + x.line : '')) + '</code>' : '') + '</li>')
    .join('');

  const perfHtml = s.perf && s.perf.enabled
    ? '<p>LCP ' + esc(sm.perf && sm.perf.lcp ? Math.round(sm.perf.lcp.start) + ' ms' : '—') + '，CLS ' + esc(((s.perf.cls || 0)).toFixed(3)) +
      '，长任务 ' + ((s.perf.longtasks || []).length) + ' 个</p>'
    : '<p>未采集性能</p>';

  const dataJson = JSON.stringify(s).replace(/</g, '\\u003c');

  return (
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>BugReel 报告 · ' + esc(pageTitle) + '</title>' +
    '<style>body{font:15px/1.7 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;max-width:1060px;margin:0 auto;padding:32px;color:#1b1f27}' +
    'h1{font-size:28px;margin:0 0 6px}h2{font-size:20px;margin:32px 0 12px}' +
    'code{font-family:ui-monospace,Menlo,monospace;background:#f2f3f8;padding:1px 6px;border-radius:4px;font-size:12.5px}' +
    'table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #e5e7eb;padding:10px 12px;text-align:left;vertical-align:top}' +
    'th{background:#f8fafc}.meta{color:#6b7280;font-size:13px}pre{background:#f8fafc;border:1px solid #e5e7eb;border-radius:8px;padding:14px;white-space:pre-wrap;font-size:13px}' +
    'img,video{max-width:100%}</style></head><body>' +
    '<h1>' + esc(pageTitle) + ' <span class="meta">· BugReel 测试报告</span></h1>' +
    '<div class="meta">' + esc((m.page && m.page.url) || '') + ' · ' + esc(fmtDateTime(m.startedAt)) + ' · 时长 ' + esc(fmtDur(m.durationMs)) + '</div>' +
    '<h2>概要</h2><p>步骤 ' + (c.steps || 0) + ' 个，请求 ' + (c.requests || 0) + ' 个（失败 ' + (c.failedRequests || 0) + ' / HTTP 错误 ' + (c.httpErrors || 0) +
    '），console error ' + (c.consoleErrors || 0) + ' 条，未捕获异常 ' + (c.exceptions || 0) + ' 个。</p>' +
    perfHtml +
    (videoTag ? '<h2>录屏回放</h2>' + videoTag : '') +
    '<h2>复现步骤</h2><ol>' + (stepsHtml || '<li>无</li>') + '</ol>' +
    '<h2>网络请求（' + net.length + '）</h2><table><thead><tr><th>时间</th><th>方法</th><th>状态</th><th>地址</th><th>耗时</th><th>发起位置</th></tr></thead><tbody>' +
    (netHtml || '<tr><td colspan="6">无</td></tr>') + '</tbody></table>' +
    '<h2>控制台（' + (s.console || []).length + '）</h2><ul>' + (conHtml || '<li>无</li>') + '</ul>' +
    '<h2>AI 摘要</h2><pre>' + esc(buildAiText(s)) + '</pre>' +
    '<script type="application/json" id="bugreel-data">' + dataJson + '</' + 'script>' +
    '</body></html>'
  );
}

async function exportHtml() {
  if (!S) return;
  let videoTag = '';
  if (VIDEO_BLOB && VIDEO_BLOB.size <= 25 * 1024 * 1024) {
    try {
      const dataUrl = await blobToDataUrl(VIDEO_BLOB);
      videoTag = '<video controls src="' + dataUrl + '"></video>';
    } catch (e) {}
  }
  const html = buildStandaloneHtml(S, BLOBS, videoTag);
  downloadText(html, baseName() + '.html', 'text/html;charset=utf-8');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (e) {
    return false;
  }
}

async function copyPrompt() {
  if (!AI_PROMPT) return;
  const ok = await copyText(AI_PROMPT);
  toast(ok ? '已复制 AI 提示词' : '复制失败，请手动复制');
}

// ---------------- 截图标注 ----------------

function redrawAnno() {
  const c = $('annoCanvas');
  const ctx = c.getContext('2d');
  if (!anno.img) return;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(anno.img, 0, 0, c.width, c.height);
  const scale = Math.max(1, c.width / 1280);
  for (const s of anno.shapes) drawShape(ctx, s, scale);
}

function drawShape(ctx, s, scale) {
  ctx.strokeStyle = '#ef4444';
  ctx.fillStyle = 'rgba(239,68,68,0.14)';
  ctx.lineWidth = Math.max(3, 3.5 * scale);
  if (s.tool === 'rect') {
    const x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2);
    const w = Math.abs(s.x2 - s.x1), h = Math.abs(s.y2 - s.y1);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  } else if (s.tool === 'arrow') {
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    const L = 16 * scale;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(s.x2, s.y2);
    ctx.lineTo(s.x2 - L * Math.cos(a - 0.45), s.y2 - L * Math.sin(a - 0.45));
    ctx.lineTo(s.x2 - L * Math.cos(a + 0.45), s.y2 - L * Math.sin(a + 0.45));
    ctx.closePath(); ctx.fill();
  } else if (s.tool === 'text') {
    const fs = Math.round(22 * scale);
    ctx.font = '600 ' + fs + 'px sans-serif';
    const w = ctx.measureText(s.text).width;
    ctx.fillStyle = 'rgba(239,68,68,0.92)';
    ctx.fillRect(s.x - 6 * scale, s.y - fs, w + 12 * scale, fs * 1.35);
    ctx.fillStyle = '#fff';
    ctx.fillText(s.text, s.x, s.y);
  }
}

function openAnno(src, title) {
  if (!src) return;
  $('annoModal').classList.remove('hidden');
  $('annoTitle').textContent = title || '截图标注';
  anno.shapes = [];
  const img = new Image();
  img.onload = () => {
    const c = $('annoCanvas');
    c.width = img.naturalWidth || 1280;
    c.height = img.naturalHeight || 720;
    anno.img = img;
    redrawAnno();
  };
  img.src = src;
}

function closeAnno() {
  $('annoModal').classList.add('hidden');
  anno.img = null;
  anno.shapes = [];
}

function canvasPos(e) {
  const c = $('annoCanvas');
  const r = c.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * (c.width / r.width)),
    y: ((e.clientY - r.top) * (c.height / r.height)),
  };
}

function setTool(tool) {
  anno.tool = tool;
  document.querySelectorAll('.anno-tools button[data-tool]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === tool);
  });
}

// ---------------- 事件绑定 ----------------

function bindEvents() {
  document.querySelectorAll('.tab').forEach((t) => {
    t.addEventListener('click', () => activateTab(t.dataset.tab));
  });

  $('btnJson').addEventListener('click', exportJson);
  $('btnHar').addEventListener('click', exportHar);
  $('btnVideo').addEventListener('click', exportVideo);
  $('btnHtml').addEventListener('click', exportHtml);
  $('btnPrompt').addEventListener('click', copyPrompt);
  $('btnPrompt2').addEventListener('click', copyPrompt);

  $('sessionSelect').addEventListener('change', (e) => switchSession(e.target.value));

  $('netSearch').addEventListener('input', renderNetwork);
  $('netProblems').addEventListener('change', renderNetwork);
  $('netSlow').addEventListener('change', renderNetwork);
  $('conFilter').addEventListener('change', renderConsole);

  $('netBody').addEventListener('click', (e) => {
    const tr = e.target.closest('tr.net-row');
    if (!tr) return;
    const i = Number(tr.dataset.i);
    const detail = $('netBody').querySelector('tr[data-detail="' + i + '"]');
    if (!detail) return;
    if (detail.classList.contains('hidden')) {
      if (!detail.dataset.built) {
        detail.firstElementChild.innerHTML = netDetailHtml(NET_VIEW[i] || {});
        detail.dataset.built = '1';
      }
      detail.classList.remove('hidden');
    } else {
      detail.classList.add('hidden');
    }
  });

  $('stepsList').addEventListener('click', (e) => {
    const img = e.target.closest('img.step-shot');
    if (!img) return;
    openAnno(img.src, '截图标注');
  });

  // 标注
  document.querySelectorAll('.anno-tools button[data-tool]').forEach((b) => {
    b.addEventListener('click', () => setTool(b.dataset.tool));
  });
  $('annoUndo').addEventListener('click', () => { anno.shapes.pop(); redrawAnno(); });
  $('annoClear').addEventListener('click', () => { anno.shapes = []; redrawAnno(); });
  $('annoClose').addEventListener('click', closeAnno);
  $('annoDownload').addEventListener('click', () => {
    const c = $('annoCanvas');
    if (!anno.img) return;
    const dataUrl = c.toDataURL('image/png');
    triggerDownload(dataUrl, 'annotation-' + Date.now() + '.png');
    toast('已开始下载标注图');
  });

  const canvas = $('annoCanvas');
  canvas.addEventListener('pointerdown', (e) => {
    if (!anno.img) return;
    e.preventDefault();
    const p = canvasPos(e);
    if (anno.tool === 'text') {
      const text = window.prompt('标注文字');
      if (text && text.trim()) {
        anno.shapes.push({ tool: 'text', x: p.x, y: p.y, text: text.trim().slice(0, 60) });
        redrawAnno();
      }
      return;
    }
    anno.drawing = { tool: anno.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    anno.shapes.push(anno.drawing);
    anno.dragging = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    redrawAnno();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!anno.dragging || !anno.drawing) return;
    const p = canvasPos(e);
    anno.drawing.x2 = p.x;
    anno.drawing.y2 = p.y;
    redrawAnno();
  });
  const endDrag = () => {
    if (!anno.dragging) return;
    anno.dragging = false;
    if (anno.drawing) {
      const s = anno.drawing;
      if (Math.abs(s.x2 - s.x1) < 6 && Math.abs(s.y2 - s.y1) < 6) anno.shapes.pop();
    }
    anno.drawing = null;
    redrawAnno();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('annoModal').classList.contains('hidden')) closeAnno();
  });
}

boot();
