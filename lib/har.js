(function (root) {
  'use strict';

  function parseQuery(url) {
    var out = [];
    try {
      var u = new URL(url);
      u.searchParams.forEach(function (v, k) {
        out.push({ name: k, value: v });
      });
    } catch (e) {}
    return out;
  }

  function headersToArray(headers) {
    var out = [];
    if (!headers) return out;
    Object.keys(headers).forEach(function (k) {
      out.push({ name: k, value: String(headers[k]) });
    });
    return out;
  }

  function toHar(session) {
    var meta = session.meta || {};
    var startedMs = Date.parse(meta.startedAt) || Date.now();
    var net = session.network || [];
    var entries = net.map(function (r) {
      var time = typeof r.durationMs === 'number' ? r.durationMs : 0;
      var t = r.timing || {};
      var entry = {
        startedDateTime: new Date(startedMs + (r.t || 0)).toISOString(),
        time: time,
        request: {
          method: r.method || 'GET',
          url: r.url || '',
          httpVersion: '',
          cookies: [],
          headers: headersToArray(r.requestHeaders),
          queryString: parseQuery(r.url || ''),
          headersSize: -1,
          bodySize: r.postData ? r.postData.length : 0,
        },
        response: {
          status: r.status || 0,
          statusText: r.statusText || (r.failed ? r.failed : ''),
          httpVersion: r.protocol || '',
          cookies: [],
          headers: headersToArray(r.responseHeaders),
          content: {
            size: r.size || 0,
            mimeType: r.mimeType || '',
            text: r.responsePreview && r.responsePreview.body ? r.responsePreview.body : '',
          },
          redirectURL: r.redirectTo || '',
          headersSize: -1,
          bodySize: r.size || -1,
        },
        cache: {},
        timings: {
          blocked: -1,
          dns: typeof t.dnsMs === 'number' ? t.dnsMs : -1,
          connect: typeof t.connectMs === 'number' ? t.connectMs : -1,
          ssl: typeof t.sslMs === 'number' ? t.sslMs : -1,
          send: typeof t.sendMs === 'number' ? t.sendMs : -1,
          wait: typeof t.ttfbMs === 'number' ? t.ttfbMs : 0,
          receive: typeof t.downloadMs === 'number' ? t.downloadMs : 0,
        },
        _resourceType: r.type || null,
      };
      if (r.postData) {
        entry.request.postData = {
          mimeType: (r.requestHeaders && r.requestHeaders['Content-Type']) || '',
          text: r.postData,
        };
      }
      if (r.initiator) {
        entry._initiator = r.initiator;
      }
      return entry;
    });

    return {
      log: {
        version: '1.2',
        creator: { name: 'BugReel', version: meta.version || '2.0.0' },
        pages: [
          {
            startedDateTime: meta.startedAt || new Date(startedMs).toISOString(),
            id: 'page_1',
            title: (meta.page && meta.page.title) || '',
            pageTimings: {},
          },
        ],
        entries: entries,
      },
    };
  }

  root.BugReelHar = { toHar: toHar };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { toHar: toHar };
  }
})(typeof self !== 'undefined' ? self : globalThis);
