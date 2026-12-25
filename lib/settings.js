(function (root) {
  'use strict';

  var STORAGE_KEY = 'settings';
  var DEFAULTS = {
    slowMs: 1500,
    bodyLimitKB: 4,
    maxSessions: 10,
    openReport: true,
    optVideo: true,
    optShots: true,
    optPerf: true,
    optBody: true,
    optSensitive: false,
  };

  function clampInt(v, def, min, max) {
    var n = Number(v);
    if (!isFinite(n)) return def;
    n = Math.round(n);
    return Math.min(max, Math.max(min, n));
  }

  function normalize(raw) {
    var r = raw || {};
    return {
      slowMs: clampInt(r.slowMs, DEFAULTS.slowMs, 100, 60000),
      bodyLimitKB: clampInt(r.bodyLimitKB, DEFAULTS.bodyLimitKB, 1, 64),
      maxSessions: clampInt(r.maxSessions, DEFAULTS.maxSessions, 1, 100),
      openReport: r.openReport !== false,
      optVideo: r.optVideo !== false,
      optShots: r.optShots !== false,
      optPerf: r.optPerf !== false,
      optBody: r.optBody !== false,
      optSensitive: r.optSensitive === true,
    };
  }

  root.BugReelSettings = { STORAGE_KEY: STORAGE_KEY, DEFAULTS: DEFAULTS, normalize: normalize };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STORAGE_KEY: STORAGE_KEY, DEFAULTS: DEFAULTS, normalize: normalize };
  }
})(typeof self !== 'undefined' ? self : globalThis);
