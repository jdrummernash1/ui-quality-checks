/*
 * ui-checks.js: five browser checks for any web page, with no dependencies.
 *
 *   tap      every visible control has a hit area of at least 44 x 44 px (aim for 48)
 *   contrast text meets WCAG AA against its real background (4.5:1, or 3:1 for large text)
 *   size     sibling buttons in the same bar or row share one height (and one width when icon-only)
 *   overlap  no two controls overlap each other (nesting is fine)
 *   jump     opening or closing an expandable (details, aria-expanded) never moves the control you tapped
 *            on screen (new content grows below it, or the page keeps it anchored)
 *
 * Use it three ways:
 *   1. Paste this file into the browser console, then run: await uiChecks.all()
 *   2. Add it to a test page with a <script> tag and call uiChecks.all() from your tests.
 *   3. Run checks/run.mjs from Node to open a page headless at a width, in light and dark, and print a report.
 *
 * Every check returns {name, ok, problems: [text, ...]}. Nothing is sent anywhere; the page is only read
 * (the jump check clicks expandables and puts them back the way it found them).
 */
(function (root) {
  'use strict';
  const MIN = 44;
  const CONTROLS = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=switch], [role=checkbox], [role=tab], [tabindex]:not([tabindex="-1"])';

  const label = e => {
    const tag = e.tagName.toLowerCase();
    const id = e.id ? '#' + e.id : '';
    const cls = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const txt = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || e.getAttribute('name') || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return tag + id + cls + (txt ? ' "' + txt + '"' : '');
  };

  const shown = e => {
    if (!e.getClientRects().length) return false;
    if (e.closest('[hidden], [aria-hidden=true], [inert]')) return false;
    const d = e.closest('details:not([open])');
    if (d && !e.closest('summary')) return false;
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) return false;
    const b = e.getBoundingClientRect();
    return b.width >= 2 && b.height >= 2;
  };

  const controls = () => [...new Set(document.querySelectorAll(CONTROLS))].filter(shown);

  // Inline links inside running text are exempt from the size rules (WCAG 2.5.8 "inline" exception).
  const inlineLink = e => {
    if (e.tagName !== 'A') return false;
    const p = e.parentElement; if (!p) return false;
    const own = [...p.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 2);
    return own && getComputedStyle(e).display === 'inline';
  };

  // ---------- tap ----------
  // A box smaller than 44 px still passes when real hit testing 22 px either side of its centre lands on it
  // (an invisible ::before or padding extension, or a label wrapped around a check box).
  function tap() {
    const problems = [];
    controls().forEach(e => {
      if (inlineLink(e)) return;
      const b = e.getBoundingClientRect();
      let w = b.width, h = b.height;
      if (w >= MIN && h >= MIN) return;
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2, r = MIN / 2 - 0.1;
      const lab = e.closest('label') || (e.labels && e.labels[0]);
      const hit = (x, y) => {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
        const t = document.elementFromPoint(x, y);
        return !!t && (t === e || e.contains(t) || (!!lab && lab.contains(t)));
      };
      if (w < MIN && hit(cx - r, cy) && hit(cx + r, cy)) w = MIN;
      if (h < MIN && hit(cx, cy - r) && hit(cx, cy + r)) h = MIN;
      if (w < MIN || h < MIN) problems.push(label(e) + ' is ' + Math.round(w) + ' x ' + Math.round(h) + ' px');
    });
    return { name: 'tap', ok: !problems.length, problems };
  }

  // ---------- contrast ----------
  const parse = c => {
    const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const over = (f, b) => { const a = f[3]; return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1]; };
  const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // The background behind an element: composite every ancestor's background colour from the page down.
  // Returns null when an image or gradient sits behind the text (that case needs a human look).
  const backdrop = e => {
    const layers = [];
    for (let p = e; p; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let base = [255, 255, 255, 1];
    if (!layers.length || layers[layers.length - 1][3] < 1) {
      const rootBg = parse(getComputedStyle(document.documentElement).backgroundColor);
      if (rootBg && rootBg[3] > 0) base = over(rootBg, base);
      else if (matchMedia('(prefers-color-scheme: dark)').matches && getComputedStyle(document.documentElement).colorScheme.includes('dark')) base = [18, 18, 18, 1];
    }
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return base;
  };
  const opacityOf = e => { let o = 1; for (let p = e; p; p = p.parentElement) o *= parseFloat(getComputedStyle(p).opacity); return o; };

  function contrast() {
    const problems = [], unknown = [];
    document.querySelectorAll('body *').forEach(e => {
      if (e.closest('script, style, noscript, svg, canvas, video, iframe')) return;
      if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)) return;
      if (!shown(e) || e.closest('[disabled], :disabled')) return;
      const cs = getComputedStyle(e), f = parse(cs.color); if (!f) return;
      const o = opacityOf(e); if (o < 0.3) return;
      const bg = backdrop(e);
      const txt = e.textContent.trim().replace(/\s+/g, ' ').slice(0, 30);
      if (!bg) { unknown.push(txt); return; }
      const px = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700;
      const need = px >= 24 || (px >= 18.66 && bold) ? 3 : 4.5;
      const cr = ratio(over([f[0], f[1], f[2], f[3] * o], bg), bg);
      if (cr < need - 0.01) problems.push(cr.toFixed(2) + ':1 (needs ' + need + ') "' + txt + '"');
    });
    const out = { name: 'contrast', ok: !problems.length, problems };
    if (unknown.length) out.notes = [unknown.length + ' text item(s) sit on an image or gradient: check those by eye'];
    return out;
  }

  // ---------- size ----------
  function size() {
    const problems = [], groups = new Map();
    document.querySelectorAll('button, [role=button], a.button, a.btn, .btn, .chip').forEach(e => {
      if (!shown(e)) return;
      const p = e.parentElement; if (!p) return;
      if (!groups.has(p)) groups.set(p, []);
      groups.get(p).push({ e, b: e.getBoundingClientRect() });
    });
    groups.forEach((list, p) => {
      if (list.length < 2) return;
      const rows = [];
      list.forEach(x => { const row = rows.find(r => Math.abs(r.t - x.b.top) < x.b.height / 2); if (row) row.items.push(x); else rows.push({ t: x.b.top, items: [x] }); });
      rows.forEach(({ items }) => {
        if (items.length < 2) return;
        const hs = items.map(x => x.b.height), ws = items.map(x => x.b.width);
        const iconOnly = items.every(x => !(x.e.textContent || '').trim());
        const dh = Math.max(...hs) - Math.min(...hs), dw = Math.max(...ws) - Math.min(...ws);
        if (dh > 2 || (iconOnly && dw > 2)) problems.push(label(p).split(' "')[0] + ': ' + items.map(x => label(x.e) + ' ' + Math.round(x.b.width) + 'x' + Math.round(x.b.height)).join(', '));
      });
    });
    return { name: 'size', ok: !problems.length, problems };
  }

  // ---------- overlap ----------
  function overlap() {
    const problems = [];
    const els = controls().map(e => ({ e, b: e.getBoundingClientRect() }));
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i], c = els[j];
      if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
      const lab = a.e.closest('label'); if (lab && lab.contains(c.e)) continue;
      const w = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left);
      const h = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top);
      if (w > 2 && h > 2) problems.push(label(a.e) + ' overlaps ' + label(c.e) + ' by ' + Math.round(w) + ' x ' + Math.round(h) + ' px');
    }
    return { name: 'overlap', ok: !problems.length, problems };
  }

  // ---------- jump ----------
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function jump(opts) {
    const limit = (opts && opts.limit) || 6, settle = (opts && opts.settle) || 450;
    const problems = [];
    const toggles = [...document.querySelectorAll('details > summary, [aria-expanded]')].filter(shown).slice(0, limit);
    for (const t of toggles) {
      for (let pass = 0; pass < 2; pass++) {
        t.scrollIntoView({ block: 'center' }); await wait(120);
        const y0 = t.getBoundingClientRect().top;
        t.click(); await wait(settle);
        const what = label(t) + (pass ? ' (closing)' : ' (opening)');
        if (!t.isConnected) { problems.push(what + ': the control was removed from the page'); break; }
        const dy = t.getBoundingClientRect().top - y0;
        if (Math.abs(dy) > 4) problems.push(what + ': the control moved ' + Math.round(dy) + ' px on screen');
      }
    }
    window.scrollTo(0, 0);
    const out = { name: 'jump', ok: !problems.length, problems };
    if (!toggles.length) out.notes = ['no expandables found (details or aria-expanded)'];
    return out;
  }

  async function all(opts) {
    const res = [tap(), contrast(), size(), overlap(), await jump(opts)];
    if (typeof console !== 'undefined' && !(opts && opts.quiet)) {
      res.forEach(r => {
        console.log((r.ok ? 'OK   ' : 'FAIL ') + r.name + (r.ok ? '' : ' (' + r.problems.length + ')'));
        r.problems.slice(0, 20).forEach(p => console.log('     ' + p));
        (r.notes || []).forEach(n => console.log('     note: ' + n));
      });
    }
    return res;
  }

  root.uiChecks = { tap, contrast, size, overlap, jump, all, MIN };
})(typeof window !== 'undefined' ? window : globalThis);
