(() => {
  if (window.__bugreelTrackerInstalled) return;
  window.__bugreelTrackerInstalled = true;

  let active = false;

  function send(ev) {
    try {
      chrome.runtime.sendMessage({ type: 'TRACKER_EVENT', event: ev }).catch(() => {});
    } catch (e) {}
  }

  function cssEscape(s) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(s);
    return String(s).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
  }

  function textOf(el, max) {
    if (!el) return '';
    let t = '';
    try {
      t = (el.innerText || el.textContent || '').trim();
    } catch (e) {}
    t = t.replace(/\s+/g, ' ');
    return max ? t.slice(0, max) : t;
  }

  function selectorFor(el) {
    if (!el || el.nodeType !== 1) return null;
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 5) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        part += '#' + cssEscape(cur.id);
        parts.unshift(part);
        break;
      }
      const cls =
        typeof cur.className === 'string'
          ? cur.className
              .trim()
              .split(/\s+/)
              .filter((c) => c && /^[a-zA-Z_][\w-]*$/.test(c))
              .slice(0, 2)
          : [];
      if (cls.length) part += '.' + cls.map(cssEscape).join('.');
      const parent = cur.parentElement;
      if (parent) {
        const same = Array.prototype.filter.call(parent.children, (c) => c.tagName === cur.tagName);
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(cur) + 1) + ')';
      }
      parts.unshift(part);
      cur = cur.parentElement;
      depth += 1;
    }
    return parts.join(' > ');
  }

  function interactiveTarget(target) {
    if (!target || target.nodeType !== 1) return null;
    return (
      target.closest(
        'a,button,input,select,textarea,label,summary,[role="button"],[role="link"],[role="menuitem"],[role="tab"],[onclick]',
      ) || target
    );
  }

  function labelFor(el) {
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    const aria = el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title'));
    const text = textOf(el, 60);
    const placeholder = el.getAttribute && el.getAttribute('placeholder');
    const name = el.getAttribute && (el.getAttribute('name') || el.id);
    let s = aria || text || placeholder || name || tag;
    if (tag === 'input' && el.type === 'submit') s = el.value || '提交';
    if (tag === 'input' && (el.type === 'checkbox' || el.type === 'radio')) s = aria || name || '复选框';
    return String(s).replace(/\s+/g, ' ').trim().slice(0, 48);
  }

  document.addEventListener(
    'click',
    (e) => {
      if (!active) return;
      const raw = e.target;
      if (!raw || raw.nodeType !== 1) return;
      const el = interactiveTarget(raw);
      if (!el) return;
      const label = labelFor(el);
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      send({
        type: 'click',
        label: '点击「' + label + '」',
        selector: selectorFor(el),
        text: textOf(el, 80),
        tag: el.tagName.toLowerCase(),
        x: Math.round(e.clientX || 0),
        y: Math.round(e.clientY || 0),
        elementRect: rect
          ? [
              Math.round(rect.left),
              Math.round(rect.top),
              Math.round(rect.width),
              Math.round(rect.height),
            ]
          : null,
        url: location.href,
        title: document.title,
        viewport: { w: window.innerWidth, h: window.innerHeight },
      });
    },
    true,
  );

  document.addEventListener(
    'change',
    (e) => {
      if (!active) return;
      const el = e.target;
      if (!el || el.nodeType !== 1) return;
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;
      const type = (el.type || '').toLowerCase();
      if (['button', 'submit', 'reset', 'file', 'image'].includes(type)) return;

      let value;
      let masked = false;
      if (type === 'password') {
        value = '••••••';
        masked = true;
      } else if (type === 'checkbox' || type === 'radio') {
        value = el.checked ? '已选中' : '取消选中';
      } else if (tag === 'select') {
        const opt = el.selectedOptions && el.selectedOptions[0];
        value = String((opt ? opt.textContent : el.value) || '').trim().slice(0, 80);
      } else {
        value = String(el.value == null ? '' : el.value).slice(0, 80);
      }

      const field = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.name || el.id || tag;
      send({
        type: 'input',
        label: '在「' + String(field).slice(0, 32) + '」输入' + (masked ? '（已脱敏）' : '「' + value + '」'),
        selector: selectorFor(el),
        field: String(field),
        value,
        masked,
        tag,
        inputType: type,
        url: location.href,
        title: document.title,
      });
    },
    true,
  );

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'TRACKER_SET') {
      active = !!msg.active;
      sendResponse({ ok: true, active });
      return;
    }
    if (msg && msg.type === 'TRACKER_PING') {
      sendResponse({ active });
      return;
    }
  });

  try {
    chrome.runtime
      .sendMessage({ type: 'TRACKER_HELLO' })
      .then((res) => {
        active = !!(res && res.active);
      })
      .catch(() => {});
  } catch (e) {}
})();
