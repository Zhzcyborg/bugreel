'use strict';

const $ = (id) => document.getElementById(id);

let pollTimer = null;
let elapsedTimer = null;
let lastSessionId = null;

const Settings = typeof BugReelSettings !== 'undefined' ? BugReelSettings : {
  STORAGE_KEY: 'settings',
  DEFAULTS: { slowMs: 1500, bodyLimitKB: 4, maxSessions: 10, openReport: true, optVideo: true, optShots: true, optPerf: true, optBody: true, optSensitive: false },
  normalize: (x) => Object.assign({}, x),
};
let SETTINGS = Settings.normalize(null);
let settingsDirty = false;
let pendingSaveTimer = null;
let saveChain = Promise.resolve();

function queueWrite(value) {
  const payload = { [Settings.STORAGE_KEY]: value };
  saveChain = saveChain
    .then(() => chrome.storage.local.set(payload))
    .catch(() => {});
  return saveChain;
}

function fillSettings() {
  $('setSlowMs').value = SETTINGS.slowMs;
  $('setBodyKB').value = SETTINGS.bodyLimitKB;
  $('setMaxSessions').value = SETTINGS.maxSessions;
  $('setOpenReport').checked = SETTINGS.openReport;
  $('optVideo').checked = SETTINGS.optVideo;
  $('optShots').checked = SETTINGS.optShots;
  $('optPerf').checked = SETTINGS.optPerf;
  $('optBody').checked = SETTINGS.optBody;
  $('optSensitive').checked = SETTINGS.optSensitive;
}

function collectSettings() {
  return Settings.normalize({
    slowMs: $('setSlowMs').value,
    bodyLimitKB: $('setBodyKB').value,
    maxSessions: $('setMaxSessions').value,
    openReport: $('setOpenReport').checked,
    optVideo: $('optVideo').checked,
    optShots: $('optShots').checked,
    optPerf: $('optPerf').checked,
    optBody: $('optBody').checked,
    optSensitive: $('optSensitive').checked,
  });
}

async function loadSettings() {
  try {
    const r = await chrome.storage.local.get(Settings.STORAGE_KEY);
    if (settingsDirty) return;
    SETTINGS = Settings.normalize(r && r[Settings.STORAGE_KEY]);
  } catch (e) {
    if (settingsDirty) return;
    SETTINGS = Settings.normalize(null);
  }
  fillSettings();
}

function saveSettings() {
  settingsDirty = true;
  clearTimeout(pendingSaveTimer);
  SETTINGS = collectSettings();
  fillSettings();
  return queueWrite(SETTINGS);
}

function saveSettingsLazy() {
  settingsDirty = true;
  clearTimeout(pendingSaveTimer);
  pendingSaveTimer = setTimeout(() => {
    SETTINGS = collectSettings();
    queueWrite(SETTINGS);
  }, 300);
}

function flushSettings() {
  if (!settingsDirty) return;
  clearTimeout(pendingSaveTimer);
  SETTINGS = collectSettings();
  queueWrite(SETTINGS);
}

function setPill(text, cls) {
  const el = $('statusPill');
  el.textContent = text;
  el.className = 'pill' + (cls ? ' ' + cls : '');
}

function showPane(name) {
  for (const id of ['idle', 'recording', 'done']) {
    $(id).classList.toggle('hidden', id !== name);
  }
}

function showError(msg) {
  const el = $('errorBar');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideError() {
  $('errorBar').classList.add('hidden');
}

async function send(msg) {
  try {
    return await chrome.runtime.sendMessage(msg);
  } catch (e) {
    return { ok: false, error: '扩展后台无响应：' + String((e && e.message) || e) };
  }
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0] ? tabs[0] : null;
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function stopElapsed() {
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
}

function startElapsed(startedAt) {
  stopElapsed();
  const tick = () => {
    $('cntTime').textContent = Math.max(0, Math.round((Date.now() - startedAt) / 1000)) + 's';
  };
  tick();
  elapsedTimer = setInterval(tick, 1000);
}

function renderRecording(st) {
  $('cntReq').textContent = st.requests;
  $('cntSteps').textContent = st.steps || 0;
  $('cntErr').textContent = st.exceptions;
  $('recTabInfo').textContent = st.title || st.url || '';
  $('recTabInfo').title = st.url || '';
  $('videoBadge').classList.toggle('hidden', !st.video);
  const note = $('interruptNote');
  if (st.interrupted) {
    note.textContent = '录制已中断，可停止并保存已有数据。';
    note.classList.remove('hidden');
  } else {
    note.classList.add('hidden');
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(async () => {
    const st = await send({ type: 'STATUS' });
    if (!st || !st.recording) {
      stopPolling();
      stopElapsed();
      await init();
      return;
    }
    renderRecording(st);
  }, 700);
}

async function showIdle() {
  showPane('idle');
  setPill('未开始', '');
  const tab = await getActiveTab();
  if (tab) {
    $('tabInfo').textContent = tab.title || tab.url || '';
    $('tabInfo').title = tab.url || '';
  } else {
    $('tabInfo').textContent = '未找到当前标签页';
  }
  try {
    const res = await chrome.storage.session.get('__lastResult');
    const last = res && res.__lastResult;
    const btn = $('lastReportBtn');
    if (last && last.sessionId) {
      btn.classList.remove('hidden');
      btn.textContent = '查看上次报告';
      btn.onclick = () => openReport(last.sessionId);
    } else {
      btn.classList.add('hidden');
    }
  } catch (e) {}
}

function openReport(sessionId) {
  chrome.tabs.create({
    url: chrome.runtime.getURL('report.html?id=' + encodeURIComponent(sessionId)),
  });
}

async function init() {
  hideError();
  await loadSettings();
  const st = await send({ type: 'STATUS' });
  if (st && st.recording) {
    showPane('recording');
    setPill('录制中', 'rec');
    renderRecording(st);
    startElapsed(st.startedAt);
    startPolling();
  } else {
    await showIdle();
  }
}

$('startBtn').addEventListener('click', async () => {
  hideError();
  const tab = await getActiveTab();
  if (!tab || tab.id == null) {
    showError('未找到当前标签页');
    return;
  }
  saveSettings();
  const options = {
    video: SETTINGS.optVideo,
    shots: SETTINGS.optShots,
    perf: SETTINGS.optPerf,
    body: SETTINGS.optBody,
    sensitive: SETTINGS.optSensitive,
    slowMs: SETTINGS.slowMs,
    bodyLimitKB: SETTINGS.bodyLimitKB,
  };
  $('startBtn').disabled = true;
  const res = await send({ type: 'START', tabId: tab.id, options });
  $('startBtn').disabled = false;
  if (!res || !res.ok) {
    showError((res && res.error) || '启动录制失败');
    return;
  }
  const st = await send({ type: 'STATUS' });
  if (st && st.recording) {
    showPane('recording');
    setPill('录制中', 'rec');
    renderRecording(st);
    startElapsed(st.startedAt);
    startPolling();
  }
});

$('stopBtn').addEventListener('click', async () => {
  hideError();
  $('stopBtn').disabled = true;
  stopPolling();
  stopElapsed();
  const res = await send({ type: 'STOP', openReport: SETTINGS.openReport !== false });
  $('stopBtn').disabled = false;
  if (!res || !res.ok) {
    showError((res && res.error) || '生成报告失败');
    const st = await send({ type: 'STATUS' });
    if (st && st.recording) {
      showPane('recording');
      renderRecording(st);
      startElapsed(st.startedAt);
      startPolling();
    } else {
      await showIdle();
    }
    return;
  }
  lastSessionId = res.sessionId;
  const c = (res.summary && res.summary.counts) || {};
  $('doneHead').textContent = res.filename || '';
  $('doneReq').textContent = c.requests != null ? c.requests : 0;
  $('doneSteps').textContent = c.steps != null ? c.steps : 0;
  $('doneConsole').textContent = c.consoleErrors || 0;
  $('doneException').textContent = c.exceptions || 0;
  showPane('done');
  setPill('已完成', 'done');
});

$('openReportBtn').addEventListener('click', () => {
  if (lastSessionId) openReport(lastSessionId);
});

$('againBtn').addEventListener('click', async () => {
  await init();
});

['optVideo', 'optShots', 'optPerf', 'optBody', 'optSensitive', 'setOpenReport'].forEach((id) => {
  $(id).addEventListener('change', saveSettings);
});
['setSlowMs', 'setBodyKB', 'setMaxSessions'].forEach((id) => {
  $(id).addEventListener('input', saveSettingsLazy);
  $(id).addEventListener('change', saveSettings);
});
window.addEventListener('pagehide', flushSettings);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSettings();
});

init();
