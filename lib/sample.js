(function () {
  var steps = [
    { seq: 1, t: 0, type: 'start', label: '开始录制', url: 'https://ops.example.com/#/value', title: '价值运营主屏 · 客户运营平台' },
    { seq: 2, t: 1420, type: 'click', label: '点击「价值运营主屏」', selector: 'a#nav-value', text: '价值运营主屏' },
    { seq: 3, t: 3600, type: 'input', label: '在「输入客户号码 / 名称」输入「13800138000」', selector: 'input#kw', field: '输入客户号码 / 名称', value: '13800138000', inputType: 'text' },
    { seq: 4, t: 5120, type: 'click', label: '点击「查询」', selector: 'button#search-btn.ant-btn.ant-btn-primary', text: '查询' },
    { seq: 5, t: 9980, type: 'click', label: '点击「高价值客群 · 12,480 户」', selector: 'div.segment-card:nth-of-type(2)', text: '高价值客群 · 12,480 户' },
    { seq: 6, t: 14200, type: 'navigate', label: '跳转页面：https://ops.example.com/#/value/segment/high', url: 'https://ops.example.com/#/value/segment/high', from: 'https://ops.example.com/#/value' },
    { seq: 7, t: 18750, type: 'click', label: '点击「导出明细」', selector: 'button#export-btn', text: '导出明细' },
    { seq: 8, t: 22300, type: 'click', label: '点击「确认导出」', selector: 'div.ant-modal-footer > button.ant-btn.ant-btn-primary', text: '确认导出' },
    { seq: 9, t: 28150, type: 'stop', label: '结束录制' }
  ];

  var network = [
    {
      id: 'n1', t: 640, method: 'GET', url: 'https://ops.example.com/api/dict/segment-options', type: 'Fetch',
      status: 200, statusText: 'OK', durationMs: 96, size: 2148, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false, initiator: { type: 'script', topFunction: 'loadOptions', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 214, topColumn: 12, stack: 'loadOptions @ https://ops.example.com/assets/app.3f2c.js:214:12' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 1, ttfbMs: 64, downloadMs: 31 },
      responsePreview: { body: '{"segments":[{"code":"high","name":"高价值客群","count":12480},{"code":"mid","name":"中价值客群","count":48210}]}' }
    },
    {
      id: 'n2', t: 705, method: 'GET', url: 'https://cdn.example.com/assets/vendor.9c1a4e.js', type: 'Script',
      status: 200, statusText: 'OK', durationMs: 1680, size: 486912, mimeType: 'application/javascript', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false, initiator: { type: 'parser', url: 'https://ops.example.com/' },
      timing: { dnsMs: 12, connectMs: 38, sslMs: 22, sendMs: 1, ttfbMs: 210, downloadMs: 1417 }
    },
    {
      id: 'n3', t: 5280, method: 'POST', url: 'https://ops.example.com/api/customer/list?page=1&size=50', type: 'Fetch',
      status: 200, statusText: 'OK', durationMs: 2360, size: 18432, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false,
      initiator: { type: 'script', topFunction: 'loadList', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 421, topColumn: 17, stack: 'loadList @ https://ops.example.com/assets/app.3f2c.js:421:17' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 2, ttfbMs: 2104, downloadMs: 254 },
      requestHeaders: { 'Content-Type': 'application/json', 'X-Trace-Id': 'tr-9f2ac1', Cookie: '<redacted>' },
      postData: '{"keyword":"13800138000","page":1,"size":50,"segment":"high"}',
      responsePreview: { body: '{"total":12480,"page":1,"size":50,"list":[{"custId":"13800138000","name":"张*","score":92,"tags":["5G","宽带"]}]}' }
    },
    {
      id: 'n4', t: 7720, method: 'GET', url: 'https://ops.example.com/api/customer/360?custId=13800138000', type: 'Fetch',
      status: 200, statusText: 'OK', durationMs: 318, size: 6210, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false, initiator: { type: 'script', topFunction: 'loadCustomer360', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 590, topColumn: 20, stack: 'loadCustomer360 @ https://ops.example.com/assets/app.3f2c.js:590:20' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 1, ttfbMs: 242, downloadMs: 75 }
    },
    {
      id: 'n5', t: 7840, method: 'GET', url: 'https://ops.example.com/api/customer/tags', type: 'Fetch',
      status: 200, statusText: 'OK', durationMs: 142, size: 1024, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false, initiator: { type: 'script', topFunction: 'loadTags', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 612, topColumn: 9, stack: 'loadTags @ https://ops.example.com/assets/app.3f2c.js:612:9' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 1, ttfbMs: 98, downloadMs: 43 }
    },
    {
      id: 'n6', t: 14320, method: 'GET', url: 'https://ops.example.com/api/segment/high/overview', type: 'Fetch',
      status: 200, statusText: 'OK', durationMs: 486, size: 5210, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false, initiator: { type: 'script', topFunction: 'loadOverview', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 703, topColumn: 14, stack: 'loadOverview @ https://ops.example.com/assets/app.3f2c.js:703:14' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 1, ttfbMs: 380, downloadMs: 105 }
    },
    {
      id: 'n7', t: 14410, method: 'GET', url: 'https://ops.example.com/api/segment/high/detail?page=1&size=50', type: 'Fetch',
      status: 200, statusText: 'OK', durationMs: 742, size: 26480, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false, initiator: { type: 'script', topFunction: 'loadDetail', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 761, topColumn: 11, stack: 'loadDetail @ https://ops.example.com/assets/app.3f2c.js:761:11' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 1, ttfbMs: 590, downloadMs: 151 }
    },
    {
      id: 'n8', t: 18840, method: 'GET', url: 'https://ops.example.com/api/export/fields-template', type: 'Fetch',
      status: 200, statusText: 'OK', durationMs: 118, size: 880, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false, initiator: { type: 'script', topFunction: 'openExportModal', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 1210, topColumn: 8, stack: 'openExportModal @ https://ops.example.com/assets/app.3f2c.js:1210:8' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 1, ttfbMs: 76, downloadMs: 41 }
    },
    {
      id: 'n9', t: 22340, method: 'POST', url: 'https://ops.example.com/api/export/task', type: 'Fetch',
      status: 500, statusText: 'Internal Server Error', durationMs: 312, size: 148, mimeType: 'application/json', protocol: 'http/2',
      fromCache: false, fromServiceWorker: false,
      initiator: { type: 'script', topFunction: 'startExport', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 1268, topColumn: 9, stack: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1268:9' },
      timing: { dnsMs: 0, connectMs: 0, sslMs: null, sendMs: 2, ttfbMs: 276, downloadMs: 34 },
      postData: '{"segment":"high","keyword":"13800138000","fields":["custId","name","score","tags"]}',
      responsePreview: { body: '{"code":500,"message":"export service unavailable","traceId":"a1b2c3"}' }
    },
    {
      id: 'n10', t: 22700, method: 'GET', url: 'https://ops.example.com/api/export/progress?taskId=', type: 'Fetch',
      status: null, statusText: null, durationMs: 26, size: 0, mimeType: null, protocol: null,
      failed: 'net::ERR_ABORTED', canceled: true, fromCache: false, fromServiceWorker: false,
      initiator: { type: 'script', topFunction: 'startExport', topUrl: 'https://ops.example.com/assets/app.3f2c.js', topLine: 1273, topColumn: 11, stack: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1273:11' }
    }
  ];

  var consoleItems = [
    { t: 5300, level: 'log', type: 'log', text: 'list request start: {page:1,size:50,keyword:"13800138000"}', url: 'https://ops.example.com/assets/app.3f2c.js', line: 420, column: 5, stack: 'loadList @ https://ops.example.com/assets/app.3f2c.js:420:5' },
    { t: 5720, level: 'warn', type: 'warning', text: 'Selected segment has 12480 customers; page size exceeds 50, list will be truncated.', url: 'https://ops.example.com/assets/app.3f2c.js', line: 448, column: 9, stack: 'loadList @ https://ops.example.com/assets/app.3f2c.js:448:9' },
    { t: 22652, level: 'error', type: 'error', text: 'Failed to load resource: the server responded with a status of 500 (Internal Server Error)', url: 'https://ops.example.com/api/export/task', line: null, column: null, stack: null },
    { t: 22780, level: 'error', type: 'error', text: '[export] 创建导出任务失败: Error: export service unavailable', url: 'https://ops.example.com/assets/app.3f2c.js', line: 1271, column: 13, stack: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1271:13' }
  ];

  var exceptions = [
    { t: 22820, text: 'Uncaught (in promise)', message: 'Error: export service unavailable\n    at startExport (https://ops.example.com/assets/app.3f2c.js:1274:11)', kind: 'Error', url: 'https://ops.example.com/assets/app.3f2c.js', line: 1274, column: 11, stack: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1274:11' }
  ];

  var logs = [
    { t: 22670, source: 'violation', level: 'verbose', text: "[Violation] 'click' handler took 386ms", url: 'https://ops.example.com/assets/app.3f2c.js', line: 1265, networkRequestId: null, stack: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1265:1' },
    { t: 22690, source: 'rendering', level: 'verbose', text: '[Violation] Forced reflow while executing JavaScript took 92ms', url: 'https://ops.example.com/assets/app.3f2c.js', line: 1269, networkRequestId: null, stack: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1269:1' }
  ];

  var perf = {
    enabled: true,
    segments: 1,
    cls: 0.047,
    lcp: [{ start: 2140, size: 48200, element: 'DIV.segment-summary', url: null }],
    shifts: [{ start: 1800, value: 0.047, hadRecentInput: false, sources: [{ node: 'DIV#segment-cards', from: [0, 240, 1440, 320], to: [0, 286, 1440, 274] }] }],
    longtasks: [
      { start: 22100, dur: 386, name: 'self' },
      { start: 5250, dur: 142, name: 'self' },
      { start: 18820, dur: 96, name: 'self' }
    ],
    loaf: [{
      start: 22100, dur: 386, blocking: 294, renderStart: 80, styleLayoutStart: 210,
      scripts: [{
        invoker: 'BUTTON#export-btn.onclick', invokerType: 'event-listener',
        url: 'https://ops.example.com/assets/app.3f2c.js', fn: 'startExport', pos: 1268,
        dur: 291, forcedLayout: 148, pause: 26, exec: 40
      }]
    }],
    events: [
      { start: 22100, dur: 386, name: 'click', interactionId: 5, target: 'BUTTON#export-btn' },
      { start: 18820, dur: 96, name: 'click', interactionId: 4, target: 'BUTTON#export-btn' },
      { start: 5750, dur: 48, name: 'keydown', interactionId: 3, target: 'INPUT#kw' }
    ],
    firstInput: [{ start: 4520, dur: 24, name: 'first-input', interactionId: 2, target: 'INPUT#kw' }],
    metrics: { JSHeapUsedSize: 28471232, Nodes: 4821, LayoutCount: 37, RecalcStyleCount: 54 }
  };

  var slowest = [
    { method: 'POST', url: 'https://ops.example.com/api/customer/list?page=1&size=50', status: 200, type: 'Fetch', durationMs: 2360, ttfbMs: 2104, initiator: 'loadList @ https://ops.example.com/assets/app.3f2c.js:421:17' },
    { method: 'GET', url: 'https://cdn.example.com/assets/vendor.9c1a4e.js', status: 200, type: 'Script', durationMs: 1680, ttfbMs: 210, initiator: null },
    { method: 'GET', url: 'https://ops.example.com/api/segment/high/detail?page=1&size=50', status: 200, type: 'Fetch', durationMs: 742, ttfbMs: 590, initiator: 'loadDetail @ https://ops.example.com/assets/app.3f2c.js:761:11' },
    { method: 'GET', url: 'https://ops.example.com/api/segment/high/overview', status: 200, type: 'Fetch', durationMs: 486, ttfbMs: 380, initiator: 'loadOverview @ https://ops.example.com/assets/app.3f2c.js:703:14' },
    { method: 'GET', url: 'https://ops.example.com/api/customer/360?custId=13800138000', status: 200, type: 'Fetch', durationMs: 318, ttfbMs: 242, initiator: 'loadCustomer360 @ https://ops.example.com/assets/app.3f2c.js:590:20' },
    { method: 'POST', url: 'https://ops.example.com/api/export/task', status: 500, type: 'Fetch', durationMs: 312, ttfbMs: 276, initiator: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1268:9' },
    { method: 'GET', url: 'https://ops.example.com/api/customer/tags', status: 200, type: 'Fetch', durationMs: 142, ttfbMs: 98, initiator: 'loadTags @ https://ops.example.com/assets/app.3f2c.js:612:9' },
    { method: 'GET', url: 'https://ops.example.com/api/export/fields-template', status: 200, type: 'Fetch', durationMs: 118, ttfbMs: 76, initiator: 'openExportModal @ https://ops.example.com/assets/app.3f2c.js:1210:8' },
    { method: 'GET', url: 'https://ops.example.com/api/dict/segment-options', status: 200, type: 'Fetch', durationMs: 96, ttfbMs: 64, initiator: 'loadOptions @ https://ops.example.com/assets/app.3f2c.js:214:12' },
    { method: 'GET', url: 'https://ops.example.com/api/export/progress?taskId=', status: null, type: 'Fetch', durationMs: 26, ttfbMs: null, initiator: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1273:11', failed: 'net::ERR_ABORTED' }
  ];

  var failedRequests = [
    { method: 'POST', url: 'https://ops.example.com/api/export/task', status: 500, failed: null, durationMs: 312, initiator: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1268:9' },
    { method: 'GET', url: 'https://ops.example.com/api/export/progress?taskId=', status: null, failed: 'net::ERR_ABORTED', durationMs: 26, initiator: 'startExport @ https://ops.example.com/assets/app.3f2c.js:1273:11' }
  ];

  var summary = {
    counts: {
      requests: 10, slowRequests: 2, failedRequests: 1, httpErrors: 1, console: 4, consoleErrors: 2, consoleWarns: 1,
      exceptions: 1, logs: 2, steps: 9, droppedConsole: 0, totalDurationMs: 28150
    },
    slowestRequests: slowest,
    slowRequests: slowest.filter(function (r) { return r.durationMs >= 1500; }),
    thresholds: { slowMs: 1500 },
    failedRequests: failedRequests,
    topConsoleErrors: [
      { t: 22652, level: 'error', text: 'Failed to load resource: the server responded with a status of 500 (Internal Server Error)', url: 'https://ops.example.com/api/export/task', line: null },
      { t: 22780, level: 'error', text: '[export] 创建导出任务失败: Error: export service unavailable', url: 'https://ops.example.com/assets/app.3f2c.js', line: 1271 }
    ],
    exceptions: exceptions,
    violationLogs: logs,
    perf: {
      cls: 0.047,
      lcp: { start: 2140, size: 48200, element: 'DIV.segment-summary', url: null },
      layoutShiftCount: 1,
      longtaskCount: 3,
      longestTasks: [
        { start: 22100, dur: 386, name: 'self' },
        { start: 5250, dur: 142, name: 'self' },
        { start: 18820, dur: 96, name: 'self' }
      ],
      topLoaf: [{
        start: 22100, dur: 386, blocking: 294,
        scripts: [{ url: 'https://ops.example.com/assets/app.3f2c.js', fn: 'startExport', invoker: 'BUTTON#export-btn.onclick', dur: 291, forcedLayout: 148 }]
      }],
      slowestEvents: [
        { start: 22100, dur: 386, name: 'click', interactionId: 5, target: 'BUTTON#export-btn' },
        { start: 18820, dur: 96, name: 'click', interactionId: 4, target: 'BUTTON#export-btn' },
        { start: 5750, dur: 48, name: 'keydown', interactionId: 3, target: 'INPUT#kw' }
      ]
    }
  };

  window.BUGREEL_DEMO = {
    id: 'demo',
    meta: {
      tool: 'bugreel',
      version: '2.0.0',
      startedAt: '2026-12-25T02:30:00.000Z',
      stoppedAt: '2026-12-25T02:30:28.150Z',
      durationMs: 28150,
      page: { url: 'https://ops.example.com/#/value', title: '价值运营主屏 · 客户运营平台' },
      env: {
        ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
        vw: 1440, vh: 900, dpr: 2,
        href: 'https://ops.example.com/#/value',
        title: '价值运营主屏 · 客户运营平台'
      },
      options: { body: true, sensitive: false, perf: true, shots: true, video: true, slowMs: 1500, bodyLimitKB: 4 },
      video: { available: false },
      filename: 'bugreel-ops.example.com-20261225-103000.json'
    },
    summary: summary,
    steps: steps,
    network: network,
    console: consoleItems,
    exceptions: exceptions,
    logs: logs,
    perf: perf
  };
})();
