(() => {
  if (globalThis.__REC__ && globalThis.__REC__.v === 1) return;

  const R = {
    v: 1,
    startedAt: Math.round(performance.now()),
    cls: 0,
    lcp: [],
    shifts: [],
    longtasks: [],
    loaf: [],
    events: [],
    firstInput: [],
  };

  const push = (arr, item, cap) => {
    if (arr.length < cap) arr.push(item);
  };

  const describeNode = (n) => {
    try {
      if (!n) return null;
      let s = n.nodeName || '';
      if (n.id) s += '#' + n.id;
      const cn = typeof n.className === 'string' ? n.className : '';
      if (cn) s += '.' + cn.trim().split(/\s+/).slice(0, 3).join('.');
      return s;
    } catch (e) {
      return null;
    }
  };

  const rectOf = (r) =>
    r
      ? [
          Math.round(r.x),
          Math.round(r.y),
          Math.round(r.width),
          Math.round(r.height),
        ]
      : null;

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        push(
          R.longtasks,
          { start: Math.round(e.startTime), dur: Math.round(e.duration), name: e.name },
          500,
        );
      }
    }).observe({ type: 'longtask', buffered: false });
  } catch (e) {}

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.hadRecentInput) R.cls = Math.round((R.cls + e.value) * 10000) / 10000;
        R.shifts.push({
          start: Math.round(e.startTime),
          value: Math.round(e.value * 10000) / 10000,
          hadRecentInput: !!e.hadRecentInput,
          sources: (e.sources || []).slice(0, 6).map((s) => ({
            node: describeNode(s.node),
            from: rectOf(s.previousRect),
            to: rectOf(s.currentRect),
          })),
        });
        if (R.shifts.length > 300) R.shifts.shift();
      }
    }).observe({ type: 'layout-shift', buffered: false });
  } catch (e) {}

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        push(
          R.lcp,
          {
            start: Math.round(e.startTime),
            size: Math.round(e.size || 0),
            element: describeNode(e.element),
            url: e.url || null,
          },
          100,
        );
      }
    }).observe({ type: 'largest-contentful-paint', buffered: false });
  } catch (e) {}

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        push(
          R.loaf,
          {
            start: Math.round(e.startTime),
            dur: Math.round(e.duration),
            blocking: Math.round(e.blockingDuration || 0),
            renderStart: e.renderStart ? Math.round(e.renderStart - e.startTime) : null,
            styleLayoutStart: e.styleAndLayoutStart
              ? Math.round(e.styleAndLayoutStart - e.startTime)
              : null,
            scripts: (e.scripts || []).slice(0, 12).map((s) => ({
              invoker: s.invoker || null,
              invokerType: s.invokerType || null,
              url: s.sourceURL || null,
              fn: s.sourceFunctionName || null,
              pos: s.sourceCharPosition != null ? s.sourceCharPosition : null,
              dur: Math.round(s.duration),
              forcedLayout: Math.round(s.forcedStyleAndLayoutDuration || 0),
              pause: Math.round(s.pauseDuration || 0),
            })),
          },
          200,
        );
      }
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch (e) {}

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const item = {
          start: Math.round(e.startTime),
          dur: Math.round(e.duration),
          name: e.name,
          interactionId: e.interactionId || null,
          target: describeNode(e.target),
        };
        push(R.events, item, 500);
        if (e.name === 'first-input') push(R.firstInput, item, 10);
      }
    }).observe({ type: 'event', durationThreshold: 16, buffered: false });
  } catch (e) {}

  globalThis.__REC__ = {
    v: 1,
    snapshot() {
      return {
        startedAt: R.startedAt,
        cls: R.cls,
        lcp: R.lcp.slice(-20),
        shifts: R.shifts.slice(-200),
        longtasks: R.longtasks.slice(-500),
        loaf: R.loaf.slice(-200),
        events: R.events.slice(-500),
        firstInput: R.firstInput.slice(-10),
      };
    },
  };
})();
