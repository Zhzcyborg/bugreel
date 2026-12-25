'use strict';

const DB_NAME = 'bugreel';
const DB_VER = 1;

let dbPromise = null;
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
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('transaction aborted'));
    try {
      const s = tx.objectStore(store);
      if (key === undefined) s.put(value);
      else s.put(value, key);
    } catch (e) {
      reject(e);
    }
  });
}

let mediaRecorder = null;
let tabStream = null;
let chunks = [];
let current = null;

function pickMime() {
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const m of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch (e) {}
  }
  return 'video/webm';
}

async function start(msg) {
  if (mediaRecorder) return { ok: false, error: '录屏已在进行中' };
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: 'tab',
        chromeMediaSourceId: msg.streamId,
      },
    },
  });
  const mime = pickMime();
  chunks = [];
  mediaRecorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 1500000,
  });
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size) chunks.push(e.data);
  };
  mediaRecorder.start(1000);
  tabStream = stream;
  current = { sessionId: msg.sessionId, mime };
  return { ok: true, mime };
}

async function stop(msg) {
  if (!mediaRecorder) return { ok: false, error: '当前没有进行中的录屏' };
  const recorder = mediaRecorder;
  const stream = tabStream;
  const sid = (msg && msg.sessionId) || (current && current.sessionId) || 'unknown';
  const mime = (current && current.mime) || recorder.mimeType || 'video/webm';

  await new Promise((resolve) => {
    recorder.onstop = () => resolve();
    try {
      recorder.stop();
    } catch (e) {
      resolve();
    }
  });

  if (stream) {
    try {
      stream.getTracks().forEach((t) => t.stop());
    } catch (e) {}
  }

  const blob = new Blob(chunks, { type: mime });
  mediaRecorder = null;
  tabStream = null;
  chunks = [];
  current = null;

  if (!blob.size) {
    return { ok: false, error: '录屏数据为空（可能未捕获到画面）', size: 0, mime };
  }
  await idbPut('blobs', 'video:' + sid, blob);
  return { ok: true, size: blob.size, mime };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== 'string') return;
  if (msg.type === 'OFFSCREEN_START') {
    start(msg)
      .then((r) => sendResponse(r))
      .catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
  }
  if (msg.type === 'OFFSCREEN_STOP' || msg.type === 'OFFSCREEN_CANCEL') {
    stop(msg)
      .then((r) => sendResponse(r))
      .catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
  }
});
