'use strict';

if (typeof importScripts === 'function') {
  try { importScripts('lib/settings.js'); } catch (e) {}
}
const Settings = (typeof self !== 'undefined' && self.BugReelSettings) || (typeof globalThis !== 'undefined' && globalThis.BugReelSettings) || null;

const TOOL = 'bugreel';
const VERSION = '2.0.0';
const PERF_WORLD = 'recorder-perf';
const KEEPALIVE_MS = 15000;

const MAX_CONSOLE = 5000;
const MAX_LOGS = 3000;
const MAX_BODY_BYTES = 1024 * 1024;
const BODY_PREVIEW_CHARS = 4000;

const DB_NAME = 'bugreel';
const DB_VER = 1;

let rec = null;
let keepaliveTimer = null;
let perfScriptPromise = null;
let dbPromise = null;
let shotBusy = false;
const shotQueue = [];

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

async function idbPut(store, key, value) {
  const d = await openDb();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, 'readwrite');
    const s = tx.objectStore(store);
    const req = key === undefined || key === null ? s.put(value) : s.put(value, key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll(store) {
  const d = await openDb();
  return new Promise((resolve, reject) => {
    const req = d.transaction(store, 'readonly').objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(store, key) {
  const d = await openDb();
  return new Promise((resolve, reject) => {
    const req = d.transaction(store, 'readwrite').objectStore(store).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbKeys(store) {
  const d = await openDb();
  return new Promise((resolve, reject) => {
    const req = d.transaction(store, 'readonly').objectStore(store).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

// ---------------- 设置（缺省值见 lib/settings.js） ----------------

function normSettings(raw) {
  if (Settings && typeof Settings.normalize === 'function') return Settings.normalize(raw);
  const r = raw || {};
  const c = (v, d, min, max) => {
    const n = Number(v);
    return isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
  };
  return { slowMs: c(r.slowMs, 1500, 100, 60000), bodyLimitKB: c(r.bodyLimitKB, 4, 1, 64), maxSessions: c(r.maxSessions, 10, 1, 100) };
}

async function readSettings() {
  const key = (Settings && Settings.STORAGE_KEY) || 'settings';
  let raw = null;
  try {
    const r = await chrome.storage.local.get(key);
    raw = r && r[key];
  } catch (e) {}
  return normSettings(raw);
}

async function pruneSessions(max) {
  try {
    const all = await idbGetAll('sessions');
    if (all.length <= max) return;
    all.sort((a, b) => (Date.parse(b.meta && b.meta.stoppedAt) || 0) - (Date.parse(a.meta && a.meta.stoppedAt) || 0));
    const stale = all.slice(max);
    const ids = new Set(stale.map((s) => s.id));
    if (!ids.size) return;
    const keys = await idbKeys('blobs');
    for (const k of keys) {
      const key = String(k);
      const owner = key.startsWith('video:') ? key.slice(6) : key.split(':')[0];
      if (ids.has(owner)) await idbDelete('blobs', k);
    }
    for (const s of stale) await idbDelete('sessions', s.id);
  } catch (e) {}
}

// ---------------- 基础工具 ----------------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getPerfScript() {
  if (!perfScriptPromise) {
    perfScriptPromise = fetch(chrome.runtime.getURL('perf-inject.js')).then((r) => r.text());
  }
  return perfScriptPromise;
}

function nowRel() {
  return Date.now() - rec.startedAt;
}

function cdp(method, params, tabId) {
  const target = { tabId: tabId != null ? tabId : rec.tabId };
  return chrome.debugger.sendCommand(target, method, params || {});
}

function truncate(text, max) {
  if (text == null) return null;
  const s = String(text);
  return s.length > max ? s.slice(0, max) + '…[truncated ' + (s.length - max) + ' chars]' : s;
}

function makeSessionId() {
  return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ---------------- 步骤与截图 ----------------

function addStep(partial) {
  if (!rec) return null;
  rec.seq += 1;
  const step = Object.assign({ seq: rec.seq, t: nowRel() }, partial);
  rec.steps.push(step);
  return step;
}

function scheduleShot(step) {
  if (!rec || !rec.options.shots || !step) return;
  const key = 'shot:' + step.seq;
  step.shot = key;
  shotQueue.push({
    sessionId: rec.sessionId,
    windowId: rec.windowId,
    key,
    step,
  });
  pumpShots();
}

async function grabVisible(windowId) {
  return chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 72 });
}

async function pumpShots() {
  if (shotBusy) return;
  shotBusy = true;
  try {
    while (shotQueue.length) {
      const item = shotQueue.shift();
      if (rec && rec.sessionId !== item.sessionId) continue;
      try {
        const dataUrl = await grabVisible(item.windowId);
        if (dataUrl) await idbPut('blobs', item.sessionId + ':' + item.key, dataUrl);
        else item.step.shotError = 'empty';
      } catch (e) {
        await sleep(650);
        try {
          const dataUrl = await grabVisible(item.windowId);
          if (dataUrl) await idbPut('blobs', item.sessionId + ':' + item.key, dataUrl);
          else item.step.shotError = 'empty';
        } catch (e2) {
          item.step.shotError = String((e2 && e2.message) || e2);
        }
      }
      await sleep(520);
    }
  } finally {
    shotBusy = false;
  }
}

async function drainShots(maxWaitMs) {
  const start = Date.now();
  while ((shotBusy || shotQueue.length) && Date.now() - start < maxWaitMs) {
    await sleep(120);
  }
}

// ---------------- CDP 采集：网络 ----------------

function sanitizeHeaders(headers) {
  if (!headers) return null;
  if (rec.options.sensitive) return headers;
  const out = {};
  for (const key of Object.keys(headers)) {
    if (/^(cookie|authorization|proxy-authorization|set-cookie)$/i.test(key)) {
      out[key] = '<redacted>';
    } else {
      out[key] = headers[key];
    }
  }
  return out;
}

function fmtFrame(f) {
  const fn = f.functionName || '(anonymous)';
  const url = f.url || '(native)';
  return fn + ' @ ' + url + ':' + ((f.lineNumber || 0) + 1) + ':' + ((f.columnNumber || 0) + 1);
}

function describeInitiator(init) {
  if (!init) return null;
  const out = { type: init.type || null };
  if (init.url) out.url = init.url;
  const frames = (init.stack && init.stack.callFrames) || [];
  if (frames.length) {
    const top = frames[0];
    out.topFunction = top.functionName || '(anonymous)';
    out.topUrl = top.url || null;
    out.topLine = (top.lineNumber || 0) + 1;
    out.topColumn = (top.columnNumber || 0) + 1;
    out.stack = frames.slice(0, 8).map(fmtFrame).join(' <- ');
  }
  const parentFrames = init.stack && init.stack.parent && init.stack.parent.callFrames;
  if (parentFrames && parentFrames.length) out.asyncParent = fmtFrame(parentFrames[0]);
  return out;
}

function fmtRemoteObject(o) {
  if (o == null) return '';
  if (Object.prototype.hasOwnProperty.call(o, 'value')) {
    const v = o.value;
    if (v !== null && typeof v === 'object') {
      try {
        return JSON.stringify(v);
      } catch (e) {
        return String(v);
      }
    }
    return String(v);
  }
  if (o.unserializableValue != null) return String(o.unserializableValue);
  if (o.description != null) return o.description;
  return '<' + (o.type || 'unknown') + '>';
}

function onRequestWillBeSent(p) {
  const id = p.requestId;

  if (p.redirectResponse) {
    const prev = rec.requests.get(id);
    if (prev && !prev.ended) {
      prev.status = p.redirectResponse.status;
      prev.redirectTo = p.request.url;
      prev.durationMs =
        prev._startMono != null ? Math.round((p.timestamp - prev._startMono) * 1000) : null;
      prev.ended = true;
    }
  }

  const r = {
    id,
    t: nowRel(),
    method: p.request.method,
    url: p.request.url,
    type: p.type || null,
    status: null,
    statusText: null,
    mimeType: null,
    protocol: null,
    size: null,
    durationMs: null,
    fromCache: false,
    fromServiceWorker: false,
    failed: null,
    canceled: false,
    initiator: describeInitiator(p.initiator),
    requestHeaders: sanitizeHeaders(p.request.headers),
    postData: p.request.postData != null ? truncate(p.request.postData, 4000) : null,
    responseHeaders: null,
    timing: null,
    responsePreview: null,
    _startMono: p.timestamp,
  };
  rec.requests.set(id, r);
  rec.order.push(id);
}

function onResponseReceived(p) {
  const r = rec.requests.get(p.requestId);
  if (!r) return;
  const res = p.response || {};
  r.status = res.status != null ? res.status : null;
  r.statusText = res.statusText || null;
  r.mimeType = res.mimeType || null;
  r.protocol = res.protocol || null;
  r.fromCache = !!res.fromDiskCache || !!res.fromPrefetchCache;
  r.fromServiceWorker = !!res.fromServiceWorker;
  r.responseHeaders = sanitizeHeaders(res.headers);
  r.responseT = nowRel();
  r._respMono = p.timestamp;

  if (res.timing) {
    const t = res.timing;
    const d = (a, b) => (a >= 0 && b >= 0 && b >= a ? Math.round(b - a) : null);
    r.timing = {
      dnsMs: d(t.dnsStart, t.dnsEnd),
      connectMs: d(t.connectStart, t.connectEnd),
      sslMs: d(t.sslStart, t.sslEnd),
      sendMs: d(t.sendStart, t.sendEnd),
      ttfbMs: t.sendEnd >= 0 && t.receiveHeadersEnd >= 0 ? Math.round(t.receiveHeadersEnd - t.sendEnd) : null,
    };
  }
}

function onLoadingFinished(p) {
  const r = rec.requests.get(p.requestId);
  if (!r) return;
  r.durationMs = Math.round((p.timestamp - r._startMono) * 1000);
  r.size = p.encodedDataLength != null ? Math.round(p.encodedDataLength) : null;
  if (r.timing && r._respMono != null) {
    r.timing.downloadMs = Math.max(0, Math.round((p.timestamp - r._respMono) * 1000));
  }
  if (rec.options.body) maybeLoadBody(p.requestId, r);
}

function onLoadingFailed(p) {
  const r = rec.requests.get(p.requestId);
  if (!r) return;
  r.failed = p.errorText || 'failed';
  r.canceled = !!p.canceled;
  r.durationMs = Math.round((p.timestamp - r._startMono) * 1000);
}

async function maybeLoadBody(requestId, r) {
  if (r.size != null && r.size > MAX_BODY_BYTES) return;
  const mt = (r.mimeType || '').toLowerCase();
  if (!/json|text|javascript|xml|x-www-form-urlencoded/.test(mt)) return;
  try {
    const res = await cdp('Network.getResponseBody', { requestId });
    if (!res || res.body == null) return;
    if (res.base64Encoded) {
      r.responsePreview = { binary: true, approxBytes: Math.round(res.body.length * 0.75) };
      return;
    }
    let body = res.body;
    let truncated = false;
    const maxChars = (rec && rec.options && rec.options.bodyLimitChars) || BODY_PREVIEW_CHARS;
    if (body.length > maxChars) {
      body = body.slice(0, maxChars);
      truncated = true;
    }
    r.responsePreview = truncated ? { body, truncated: true } : { body };
  } catch (e) {
    // body 可能已被浏览器释放
  }
}

// ---------------- CDP 采集：console / 异常 / 日志 / 性能 ----------------

function onConsole(p) {
  if (rec.console.length >= MAX_CONSOLE) {
    rec.droppedConsole = (rec.droppedConsole || 0) + 1;
    return;
  }
  const frames = (p.stackTrace && p.stackTrace.callFrames) || [];
  const top = frames[0] || null;
  const text = (p.args || []).map(fmtRemoteObject).join(' ');
  rec.console.push({
    t: nowRel(),
    level: p.type === 'warning' ? 'warn' : p.type === 'assert' ? 'error' : p.type,
    type: p.type,
    text: truncate(text, 2000),
    url: top ? top.url || null : null,
    line: top ? (top.lineNumber || 0) + 1 : null,
    column: top ? (top.columnNumber || 0) + 1 : null,
    stack: frames.length ? frames.slice(0, 6).map(fmtFrame).join(' <- ') : null,
  });
}

function onException(p) {
  const d = p.exceptionDetails || {};
  const frames = (d.stackTrace && d.stackTrace.callFrames) || [];
  rec.exceptions.push({
    t: nowRel(),
    text: d.text || '',
    message: d.exception && d.exception.description ? truncate(d.exception.description, 3000) : null,
    kind: (d.exception && d.exception.className) || null,
    url: d.url || (frames[0] && frames[0].url) || null,
    line: d.lineNumber != null ? d.lineNumber + 1 : null,
    column: d.columnNumber != null ? d.columnNumber + 1 : null,
    stack: frames.length ? frames.slice(0, 12).map(fmtFrame).join(' <- ') : null,
  });
}

function onLogEntry(p) {
  const e = p.entry || {};
  rec.logs.push({
    t: nowRel(),
    source: e.source || null,
    level: e.level || null,
    text: truncate(e.text || '', 1500),
    url: e.url || null,
    line: e.lineNumber != null ? e.lineNumber + 1 : null,
    networkRequestId: e.networkRequestId || null,
    stack:
      e.stackTrace && e.stackTrace.callFrames && e.stackTrace.callFrames.length
        ? e.stackTrace.callFrames.slice(0, 6).map(fmtFrame).join(' <- ')
        : null,
  });
  if (rec.logs.length > MAX_LOGS) rec.logs.shift();
}

async function capturePerf(reason) {
  if (!rec || !rec.options.perf || rec.perfCtx == null) return;
  const tabId = rec.tabId;
  const ctx = rec.perfCtx;
  if (reason === 'navigation' && rec._navCapturedCtx === ctx) return;
  try {
    const res = await chrome.debugger.sendCommand(
      { tabId },
      'Runtime.evaluate',
      {
        contextId: ctx,
        expression:
          'JSON.stringify(globalThis.__REC__ && __REC__.snapshot ? __REC__.snapshot() : null)',
        returnByValue: true,
      },
    );
    const value = res && res.result && res.result.value;
    if (!value) return;
    const snap = JSON.parse(value);
    if (!snap) return;
    rec.perfSegments.push({
      seg: rec.perfSegments.length,
      capturedAtT: Date.now() - rec.startedAt,
      reason,
      ...snap,
    });
    if (reason === 'navigation') rec._navCapturedCtx = ctx;
  } catch (e) {
    // isolated world 已销毁（导航），忽略
  }
}

function handleCdpEvent(method, p) {
  switch (method) {
    case 'Network.requestWillBeSent':
      onRequestWillBeSent(p);
      break;
    case 'Network.responseReceived':
      onResponseReceived(p);
      break;
    case 'Network.loadingFinished':
      onLoadingFinished(p);
      break;
    case 'Network.loadingFailed':
      onLoadingFailed(p);
      break;
    case 'Runtime.consoleAPICalled':
      onConsole(p);
      break;
    case 'Runtime.exceptionThrown':
      onException(p);
      break;
    case 'Log.entryAdded':
      onLogEntry(p);
      break;
    case 'Page.frameRequestedNavigation':
      if (rec.options.perf && (!rec.mainFrameId || p.frameId === rec.mainFrameId)) {
        capturePerf('navigation');
      }
      break;
    case 'Runtime.executionContextCreated': {
      const c = p.context;
      if (c && c.name === PERF_WORLD) {
        const fd = c.auxData && c.auxData.frameId;
        if (!fd || fd === rec.mainFrameId) rec.perfCtx = c.id;
      }
      break;
    }
    case 'Runtime.executionContextDestroyed': {
      if (p.executionContextId === rec.perfCtx) rec.perfCtx = null;
      break;
    }
    default:
      break;
  }
}

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (!rec || source.tabId !== rec.tabId) return;
  try {
    handleCdpEvent(method, params || {});
  } catch (e) {
    rec.errors.push(method + ': ' + String((e && e.message) || e));
  }
});

chrome.debugger.onDetach.addListener((source, reason) => {
  if (rec && source.tabId === rec.tabId && !rec.stopping) {
    rec.interrupted = String(reason || 'detached');
    persistState();
  }
});

// ---------------- 用户操作步骤（内容脚本） ----------------

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg && msg.type === 'TRACKER_HELLO') {
        sendResponse({ active: !!(rec && sender && sender.tab && sender.tab.id === rec.tabId) });
        return;
      }
      if (msg && msg.type === 'TRACKER_EVENT') {
        const ev = (msg && msg.event) || {};
        if (rec && sender && sender.tab && sender.tab.id === rec.tabId) {
          const added = addStep({
            type: ev.type,
            label: ev.label,
            selector: ev.selector,
            text: ev.text,
            tag: ev.tag,
            field: ev.field,
            value: ev.value,
            masked: !!ev.masked,
            inputType: ev.inputType,
            url: ev.url,
            title: ev.title,
            x: ev.x,
            y: ev.y,
            elementRect: ev.elementRect,
          });
          if (added && (ev.type === 'click' || ev.type === 'input')) scheduleShot(added);
        }
        sendResponse({ ok: true });
        return;
      }
      if (msg && msg.type === 'START') {
        sendResponse(await startRecording(msg.tabId, msg.options));
      } else if (msg && msg.type === 'STOP') {
        sendResponse(await stopRecording(msg));
      } else if (msg && msg.type === 'STATUS') {
        sendResponse(statusInfo());
      } else if (msg && msg.type === 'PING') {
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false, error: 'unknown message' });
      }
    } catch (e) {
      sendResponse({ ok: false, error: String((e && e.message) || e) });
    }
  })();
  return true;
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!rec || tabId !== rec.tabId) return;
  if (changeInfo.url && changeInfo.url !== rec.lastUrl) {
    const from = rec.lastUrl;
    rec.lastUrl = changeInfo.url;
    const step = addStep({
      type: 'navigate',
      url: changeInfo.url,
      title: (tab && tab.title) || '',
      from,
      label: '跳转页面：' + changeInfo.url,
    });
    scheduleShot(step);
  }
  if (changeInfo.title && rec.steps.length) {
    for (let i = rec.steps.length - 1; i >= 0; i -= 1) {
      if (rec.steps[i].type === 'navigate') {
        if (!rec.steps[i].title) rec.steps[i].title = changeInfo.title;
        break;
      }
    }
  }
});

// ---------------- 录屏（offscreen） ----------------

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: '录制当前标签页画面，用于测试回放与问题定位',
  });
}

function getMediaStreamId(tabId) {
  return new Promise((resolve, reject) => {
    try {
      chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (streamId) => {
        const err = chrome.runtime.lastError;
        if (err) reject(new Error(err.message));
        else resolve(streamId);
      });
    } catch (e) {
      reject(e);
    }
  });
}

async function startVideo(tabId, sessionId) {
  await ensureOffscreen();
  const streamId = await getMediaStreamId(tabId);
  const res = await chrome.runtime.sendMessage({ type: 'OFFSCREEN_START', streamId, sessionId });
  if (!res || !res.ok) throw new Error((res && res.error) || 'off-screen recorder failed');
  return res;
}

async function stopVideo(sessionId) {
  try {
    const res = await chrome.runtime.sendMessage({ type: 'OFFSCREEN_STOP', sessionId });
    if (res && res.ok) return { available: true, mime: res.mime, size: res.size };
    return { available: false, error: (res && res.error) || 'stop failed' };
  } catch (e) {
    return { available: false, error: String((e && e.message) || e) };
  } finally {
    try {
      await chrome.offscreen.closeDocument();
    } catch (e) {}
  }
}

// ---------------- 录制控制 ----------------

function startKeepalive() {
  stopKeepalive();
  keepaliveTimer = setInterval(async () => {
    if (!rec) return;
    try {
      await cdp('Runtime.evaluate', { expression: '1', returnByValue: true });
      rec.keepaliveFails = 0;
    } catch (e) {
      rec.keepaliveFails = (rec.keepaliveFails || 0) + 1;
      if (rec.keepaliveFails >= 3) {
        rec.interrupted = '调试会话已断开';
        stopKeepalive();
        persistState();
      }
    }
  }, KEEPALIVE_MS);
}

function stopKeepalive() {
  if (keepaliveTimer) {
    clearInterval(keepaliveTimer);
    keepaliveTimer = null;
  }
}

async function persistState() {
  if (!rec) {
    await chrome.storage.session.set({ __recStatus: null });
    return;
  }
  await chrome.storage.session.set({
    __recStatus: {
      tabId: rec.tabId,
      sessionId: rec.sessionId,
      startedAt: rec.startedAt,
      url: rec.url,
      title: rec.title,
      interrupted: rec.interrupted || null,
    },
  });
}

function statusInfo() {
  if (!rec) return { recording: false };
  return {
    recording: true,
    tabId: rec.tabId,
    sessionId: rec.sessionId,
    startedAt: rec.startedAt,
    url: rec.url,
    title: rec.title,
    requests: rec.order.length,
    console: rec.console.length,
    exceptions: rec.exceptions.length,
    logs: rec.logs.length,
    steps: rec.steps.length,
    video: !!rec.videoStarted,
    perfSegments: rec.perfSegments.length,
    interrupted: rec.interrupted || null,
  };
}

async function startRecording(tabId, options) {
  if (rec) return { ok: false, error: '已有录制在进行，请先停止当前录制' };

  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch (e) {
    return { ok: false, error: '找不到目标标签页' };
  }
  if (!tab.url || /^(chrome|edge|about|chrome-extension|devtools|view-source):/i.test(tab.url)) {
    return { ok: false, error: '当前页面不支持录制（浏览器内置页面或扩展页面）' };
  }

  try {
    await chrome.debugger.attach({ tabId }, '1.3');
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (/already attached/i.test(msg)) {
      return {
        ok: false,
        error: '该标签页已被 DevTools 或其他调试器占用，请先关闭 DevTools 再试',
      };
    }
    return { ok: false, error: '无法附加调试器：' + msg };
  }

  const saved = await readSettings();
  const st = normSettings({
    slowMs: options && options.slowMs != null ? options.slowMs : saved.slowMs,
    bodyLimitKB: options && options.bodyLimitKB != null ? options.bodyLimitKB : saved.bodyLimitKB,
  });

  rec = {
    tabId,
    windowId: tab.windowId,
    sessionId: makeSessionId(),
    startedAt: Date.now(),
    options: {
      body: !options || options.body !== false,
      sensitive: !!(options && options.sensitive),
      perf: !options || options.perf !== false,
      shots: !options || options.shots !== false,
      video: !options || options.video !== false,
      slowMs: st.slowMs,
      bodyLimitKB: st.bodyLimitKB,
      bodyLimitChars: st.bodyLimitKB * 1024,
    },
    url: tab.url,
    title: tab.title || '',
    lastUrl: tab.url,
    requests: new Map(),
    order: [],
    console: [],
    exceptions: [],
    logs: [],
    steps: [],
    seq: 0,
    perfCtx: null,
    perfScriptId: null,
    perfSegments: [],
    errors: [],
    droppedConsole: 0,
    keepaliveFails: 0,
    videoStarted: false,
  };

  try {
    await cdp('Network.enable', {
      maxTotalBufferSize: 50000000,
      maxResourceBufferSize: 20000000,
      maxPostDataSize: 200000,
    });
    await cdp('Runtime.enable');
    await cdp('Log.enable');
    await cdp('Page.enable');
    await cdp('Performance.enable');
  } catch (e) {
    rec.errors.push('enable: ' + String((e && e.message) || e));
  }

  try {
    const info = await cdp('Runtime.evaluate', {
      expression:
        "JSON.stringify({ua:navigator.userAgent,vw:innerWidth,vh:innerHeight,dpr:devicePixelRatio,href:location.href,title:document.title})",
      returnByValue: true,
    });
    if (info && info.result && info.result.value) rec.env = JSON.parse(info.result.value);
  } catch (e) {}

  if (rec.options.perf) {
    try {
      const source = await getPerfScript();
      const frameTreeRes = await cdp('Page.getFrameTree');
      const frameId = frameTreeRes.frameTree.frame.id;
      rec.mainFrameId = frameId;
      const world = await cdp('Page.createIsolatedWorld', { frameId, worldName: PERF_WORLD });
      rec.perfCtx = world.executionContextId;
      await cdp('Runtime.evaluate', {
        contextId: rec.perfCtx,
        expression: source,
        returnByValue: true,
      });
      const added = await cdp('Page.addScriptToEvaluateOnNewDocument', {
        source,
        worldName: PERF_WORLD,
      });
      rec.perfScriptId = (added && added.identifier) || null;
    } catch (e) {
      rec.errors.push('perf-init: ' + String((e && e.message) || e));
    }
  }

  if (rec.options.video) {
    try {
      await startVideo(tabId, rec.sessionId);
      rec.videoStarted = true;
    } catch (e) {
      rec.errors.push('video: ' + String((e && e.message) || e));
    }
  }

  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content/tracker.js'] });
  } catch (e) {
    rec.errors.push('tracker-inject: ' + String((e && e.message) || e));
  }
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'TRACKER_SET', active: true });
  } catch (e) {}

  const startStep = addStep({
    type: 'start',
    label: '开始录制',
    url: tab.url,
    title: tab.title || '',
  });
  scheduleShot(startStep);

  startKeepalive();
  await persistState();
  return {
    ok: true,
    sessionId: rec.sessionId,
    startedAt: rec.startedAt,
    startedAtIso: new Date(rec.startedAt).toISOString(),
  };
}

async function stopRecording(opts) {
  if (!rec) return { ok: false, error: '当前没有进行中的录制' };

  rec.stopping = true;
  const tabId = rec.tabId;
  const sessionId = rec.sessionId;

  try {
    await chrome.tabs.sendMessage(tabId, { type: 'TRACKER_SET', active: false });
  } catch (e) {}

  try {
    await capturePerf('stop');
  } catch (e) {}

  let metrics = null;
  try {
    const r = await cdp('Performance.getMetrics');
    if (r && r.metrics) {
      metrics = {};
      for (const m of r.metrics) metrics[m.name] = Math.round(m.value * 1000) / 1000;
    }
  } catch (e) {}

  addStep({ type: 'stop', label: '结束录制', url: rec.lastUrl || rec.url, title: rec.title });

  let video = { available: false };
  if (rec.options.video && rec.videoStarted) {
    video = await stopVideo(sessionId);
  } else if (rec.options.video) {
    try {
      await chrome.offscreen.closeDocument();
    } catch (e) {}
  }

  await drainShots(3000);

  if (rec.perfScriptId) {
    try {
      await cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: rec.perfScriptId });
    } catch (e) {}
  }

  stopKeepalive();
  try {
    await chrome.debugger.detach({ tabId });
  } catch (e) {}

  const stoppedAt = Date.now();
  const filename = buildFilename(rec.url, stoppedAt);
  const payload = buildPayload(rec, stoppedAt, metrics, video);
  payload.id = sessionId;
  payload.meta.filename = filename;

  try {
    await idbPut('sessions', null, payload);
  } catch (e) {
    rec.errors.push('idb: ' + String((e && e.message) || e));
  }

  try {
    await pruneSessions((await readSettings()).maxSessions);
  } catch (e) {}

  await chrome.storage.session.set({
    __recStatus: null,
    __lastResult: {
      sessionId,
      filename,
      at: stoppedAt,
      summary: payload.summary,
    },
  });

  const summary = payload.summary;
  rec = null;

  let reportTabId = null;
  if (!opts || opts.openReport !== false) {
    try {
      const created = await chrome.tabs.create({
        url: chrome.runtime.getURL('report.html?id=' + encodeURIComponent(sessionId)),
      });
      reportTabId = created && created.id != null ? created.id : null;
    } catch (e) {}
  }

  return {
    ok: true,
    sessionId,
    filename,
    summary,
    reportTabId,
    summaryCounts: summary.counts,
  };
}

// ---------------- 导出与汇总 ----------------

function cleanRequest(r) {
  const out = {
    id: r.id,
    t: r.t,
    method: r.method,
    url: r.url,
    type: r.type,
    status: r.status,
    statusText: r.statusText,
    durationMs: r.durationMs,
    size: r.size,
    mimeType: r.mimeType,
    protocol: r.protocol,
    fromCache: r.fromCache,
    fromServiceWorker: r.fromServiceWorker,
  };
  if (r.failed) {
    out.failed = r.failed;
    out.canceled = !!r.canceled;
  }
  if (r.redirectTo) out.redirectTo = r.redirectTo;
  if (r.initiator) out.initiator = r.initiator;
  if (r.timing) out.timing = r.timing;
  if (r.postData) out.postData = r.postData;
  if (r.responsePreview) out.responsePreview = r.responsePreview;
  if (r.requestHeaders) out.requestHeaders = r.requestHeaders;
  if (r.responseHeaders) out.responseHeaders = r.responseHeaders;
  return out;
}

function aggregatePerf(segments, enabled) {
  const out = {
    enabled: !!enabled,
    segments: segments.length,
    cls: 0,
    lcp: [],
    shifts: [],
    longtasks: [],
    loaf: [],
    events: [],
    firstInput: [],
  };
  for (const s of segments) {
    out.cls = Math.round((out.cls + (s.cls || 0)) * 10000) / 10000;
    if (s.lcp) out.lcp.push(...s.lcp);
    if (s.shifts) out.shifts.push(...s.shifts);
    if (s.longtasks) out.longtasks.push(...s.longtasks);
    if (s.loaf) out.loaf.push(...s.loaf);
    if (s.events) out.events.push(...s.events);
    if (s.firstInput) out.firstInput.push(...s.firstInput);
  }
  return out;
}

function buildSummary(d) {
  const st = normSettings(d.options);
  const timed = d.network.filter((r) => typeof r.durationMs === 'number');
  const mapReq = (r) => ({
    method: r.method,
    url: r.url,
    status: r.status,
    type: r.type,
    durationMs: r.durationMs,
    ttfbMs: r.timing ? r.timing.ttfbMs : null,
    initiator: r.initiator ? r.initiator.stack || r.initiator.url || r.initiator.type : null,
  });
  const slowestRequests = [...timed].sort((a, b) => b.durationMs - a.durationMs).slice(0, 15).map(mapReq);
  const slowRequests = timed
    .filter((r) => r.durationMs >= st.slowMs)
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, 15)
    .map(mapReq);

  const failedRequests = d.network
    .filter((r) => r.failed || (r.status != null && r.status >= 400))
    .slice(0, 50)
    .map((r) => ({
      method: r.method,
      url: r.url,
      status: r.status,
      failed: r.failed || null,
      durationMs: r.durationMs,
      initiator: r.initiator ? r.initiator.stack || r.initiator.url || r.initiator.type : null,
    }));

  const consoleErrors = d.console.filter((c) => c.level === 'error');
  const consoleWarns = d.console.filter((c) => c.level === 'warn');
  const p = d.perf;

  let perf = null;
  if (p && p.enabled) {
    const lcpLast = p.lcp.length ? p.lcp[p.lcp.length - 1] : null;
    perf = {
      cls: p.cls,
      lcp: lcpLast,
      layoutShiftCount: p.shifts.length,
      longtaskCount: p.longtasks.length,
      longestTasks: [...p.longtasks].sort((a, b) => (b.dur || 0) - (a.dur || 0)).slice(0, 5),
      topLoaf: [...p.loaf]
        .sort((a, b) => (b.dur || 0) - (a.dur || 0))
        .slice(0, 5)
        .map((l) => ({
          start: l.start,
          dur: l.dur,
          blocking: l.blocking,
          scripts: (l.scripts || []).slice(0, 5).map((s) => ({
            url: s.url,
            fn: s.fn,
            invoker: s.invoker,
            dur: s.dur,
            forcedLayout: s.forcedLayout,
          })),
        })),
      slowestEvents: [...p.events].sort((a, b) => (b.dur || 0) - (a.dur || 0)).slice(0, 5),
    };
  }

  return {
    counts: {
      requests: d.network.length,
      slowRequests: timed.filter((r) => r.durationMs >= st.slowMs).length,
      failedRequests: d.network.filter((r) => r.failed).length,
      httpErrors: d.network.filter((r) => r.status != null && r.status >= 400).length,
      console: d.console.length,
      consoleErrors: consoleErrors.length,
      consoleWarns: consoleWarns.length,
      exceptions: d.exceptions.length,
      logs: d.logs.length,
      steps: d.stepsCount || 0,
      droppedConsole: d.droppedConsole || 0,
      totalDurationMs: d.durationMs,
    },
    slowestRequests,
    slowRequests,
    thresholds: { slowMs: st.slowMs },
    failedRequests,
    topConsoleErrors: consoleErrors.slice(0, 20),
    exceptions: d.exceptions.slice(0, 20),
    violationLogs: d.logs
      .filter((l) => l.source === 'violation' || l.source === 'rendering')
      .slice(0, 20),
    perf,
  };
}

function buildPayload(recData, stoppedAt, metrics, video) {
  const durationMs = stoppedAt - recData.startedAt;
  const network = recData.order
    .map((id) => recData.requests.get(id))
    .filter(Boolean)
    .map(cleanRequest);
  const perf = aggregatePerf(recData.perfSegments, recData.options.perf);
  perf.metrics = metrics;

  const summary = buildSummary({
    options: recData.options,
    network,
    console: recData.console,
    exceptions: recData.exceptions,
    logs: recData.logs,
    perf,
    stepsCount: recData.steps.length,
    durationMs,
    droppedConsole: recData.droppedConsole,
  });

  return {
    meta: {
      tool: TOOL,
      version: VERSION,
      startedAt: new Date(recData.startedAt).toISOString(),
      stoppedAt: new Date(stoppedAt).toISOString(),
      durationMs,
      page: { url: recData.url, title: recData.title },
      env: recData.env || null,
      options: recData.options,
      video: video || { available: false },
      interrupted: recData.interrupted || null,
      recorderErrors: recData.errors.length ? recData.errors : undefined,
    },
    summary,
    steps: recData.steps,
    network,
    console: recData.console,
    exceptions: recData.exceptions,
    logs: recData.logs,
    perf,
  };
}

function buildFilename(pageUrl, ts) {
  let host = 'page';
  try {
    host = new URL(pageUrl).hostname.replace(/[^\w.-]+/g, '_') || 'page';
  } catch (e) {}
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  const stamp =
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    '-' +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds());
  return 'bugreel-' + host + '-' + stamp + '.json';
}
