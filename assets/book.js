/* Bot scenario book. Plain JavaScript, no build step.
   Scenarios come from scenarios.json, pictures from pics/NNN.webp. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/* Tags, their icons and their hover notes live in assets/tags.js */
const GROUPS = window.TAGS || {};
const TAG = new Map(Object.values(GROUPS).flat().map(([name, icon, note, hue]) => [name, { icon, note, hue }]));
const USER = '{{user}}';
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const TINTS = window.TINTS || {};
const pad = n => String(n).padStart(3, '0');
const pic = n => `pics/${pad(n)}.webp`;
const thumb = n => TINTS[n] ? `thumbs/${pad(n)}.webp` : pic(n);
const fold = s => s.replace(/[^\0-\x7f]/g, c => c.normalize('NFD')[0]).toLowerCase();

/* ---------- things remembered in this browser ---------- */
const store = {
  get(k, or) { try { const v = localStorage.getItem('scenario-book:' + k); return v == null ? or : JSON.parse(v); } catch (e) { return or; } },
  set(k, v) { try { localStorage.setItem('scenario-book:' + k, JSON.stringify(v)); } catch (e) {} }
};
const saved = new Set(store.get('saved', []));
let me = store.get('name', '');

/* ---------- state ---------- */
let book = [], shown = [], current = null;
const f = { q: '', tags: new Set(), saved: false, sort: 'n', view: 'wall' };

/* ---------- small helpers ---------- */
let toastTimer;
const toast = msg => {
  const t = $('toast'); t.textContent = msg;
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); } else t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { if (t.hidePopover) t.hidePopover(); else t.style.display = 'none'; }, 2200);
};
const copy = async (text, done) => {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch (e) {
    const a = make('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0';
    const host = $('reader').open ? $('reader') : document.body, back = document.activeElement;
    host.append(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    a.remove(); back && back.focus({ preventScroll: true });
    toast(ok ? done : 'Copying is blocked here. Select the text and copy it by hand.');
  }
};
const whoLine = d => d.name + (/^\d+$/.test(d.age) ? `, ${d.age}` : ` (${d.age})`);
const asText = d => `${d.title}\n${whoLine(d)}\n${d.tags.join(', ')}\n\n${d.text}`;

/* The scenario paragraph, word for word. Only {{user}} gets its own element, so it can be styled or show a name. */
const story = (el, text) => {
  el.replaceChildren();
  text.split(USER).forEach((part, i) => {
    if (i) el.append(make('b', 'you', me || USER));
    if (part) el.append(part);
  });
};
const rename = () => document.querySelectorAll('.you').forEach(e => { e.textContent = me || USER; });
const dye = (el, d) => { el.style.setProperty('--h', d.h); el.style.setProperty('--c', d.c); };

/* ---------- tags ---------- */
const tagButton = (cls, t) => {
  const b = make('button', cls); b.type = 'button'; b.dataset.tag = t;
  const { icon, note, hue } = TAG.get(t) || {};
  /* A tag without a colour of its own gets a steady one from its name */
  b.style.setProperty('--t', hue ?? [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7));
  if (icon) { const i = make('i', '', icon); i.setAttribute('aria-hidden', 'true'); b.append(i); }
  if (note) b.setAttribute('aria-description', note);
  b.append(make('span', '', t)); return b;
};
/* A picture has room for one line of tags, so it leads with the ones fewest scenarios share */
const uses = new Map();
const rareFirst = list => [...list].sort((a, b) => uses.get(a) - uses.get(b));
const onlyTag = t => { clearAll(); f.tags.add(t); refresh(); if (reader.isOpen) reader.close(); toTop(true); };
/* One note, shared by every tag. As a popover it sits above the reader too, and no card can cut it off. */
const tip = (() => {
  const box = $('tip'); let on = null, timer;
  const hide = () => { clearTimeout(timer); if (!on) return; on = null; if (box.hidePopover) { if (box.matches(':popover-open')) box.hidePopover(); } else box.style.display = 'none'; };
  const show = b => {
    const t = b.dataset.tag, note = (TAG.get(t) || {}).note; if (!note || !b.isConnected) return;
    on = b; const none = !book.some(d => d.tags.includes(t));
    box.replaceChildren(make('strong', '', t), note + (none ? ' No scenario has this tag yet.' : ''));
    if (box.showPopover) { if (!box.matches(':popover-open')) box.showPopover(); } else box.style.display = 'block';
    const r = b.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, up = r.top - h - 8;
    box.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    box.style.top = (up > 8 ? up : r.bottom + 8) + 'px';
  };
  const tagAt = e => e.target.closest?.('[data-tag]');
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const b = tagAt(e); if (b === on && b) return;
    const quick = !!on; hide(); if (b) timer = setTimeout(show, quick ? 0 : 140, b);
  });
  document.documentElement.addEventListener('pointerleave', hide);
  document.addEventListener('focusin', e => { const b = tagAt(e); hide(); if (b && b.matches(':focus-visible')) show(b); });
  addEventListener('scroll', hide, { capture: true, passive: true });
  document.addEventListener('click', hide, true);
  return { hide };
})();

/* ---------- the wall ---------- */
const SIZES = '(max-width:700px) 50vw, 250px';
const buildEntry = d => {
  const el = make('article', 'entry dyed'); el.dataset.n = d.n; dye(el, d);
  const a = make('a', 'shot'); a.href = '#s' + d.n; a.setAttribute('aria-label', `Open ${d.title}`);
  const im = make('img'); im.loading = 'lazy'; im.decoding = 'async'; im.width = 520; im.height = 780; im.alt = `Picture ${d.n}: ${d.name}`;
  if (TINTS[d.n]) { im.sizes = SIZES; im.srcset = `${thumb(d.n)} 300w, ${pic(d.n)} 520w`; }
  im.src = pic(d.n); a.append(im);
  const say = make('div', 'say'), h = make('h2'), ha = make('a'), peek = make('div', 'peek'), p = make('p', 'story');
  ha.href = '#s' + d.n; ha.tabIndex = -1; ha.append(make('span', 'n', d.n), ' ', make('span', 't', d.title)); h.append(ha);
  story(p, d.text); peek.append(p);
  const tags = make('div', 'tags');
  tags.append(...rareFirst(d.tags).map(t => { const b = tagButton('tag', t); b.tabIndex = -1; b.onclick = () => onlyTag(t); return b; }));
  const act = make('div', 'do'), c = make('button', 'link', 'Copy scenario'); c.type = 'button';
  c.onclick = () => copy(asText(d), me ? `Copied, with ${USER} left in` : 'Copied');
  act.append(c);
  say.append(h, make('p', 'who', whoLine(d)), tags, peek, act, make('p', 'file', d.file));
  const r = make('button', 'ribbon'); r.type = 'button'; r.append($('r-save').querySelector('svg').cloneNode(true), make('span', '', `Save ${d.title}`));
  r.title = 'Save'; r.onclick = () => toggleSave(d);
  el.append(a, say, r);
  d.el = el; d.img = im; d.ribbon = r; markSaved(d);
};
const markSaved = d => {
  const on = saved.has(d.n);
  d.el.classList.toggle('saved', on); d.ribbon.title = on ? 'Saved' : 'Save'; d.ribbon.setAttribute('aria-pressed', on);
  if (current === d) { $('r-save').setAttribute('aria-pressed', on); $('r-save').lastElementChild.textContent = on ? 'Saved' : 'Save'; }
};
const toggleSave = d => {
  saved.has(d.n) ? saved.delete(d.n) : saved.add(d.n);
  store.set('saved', [...saved]);
  markSaved(d); refresh();
};

/* ---------- finding ---------- */
const passes = d => {
  if (f.q && !d.hit(f.q)) return false;
  for (const t of f.tags) if (!d.tags.includes(t)) return false;
  if (f.saved && !saved.has(d.n)) return false;
  return true;
};
const facet = (host, label, isOn, toggle, count) => {
  const b = tagButton('facet', label), n = make('small'); b.append(n);
  b.onclick = () => { if (b.getAttribute('aria-disabled') === 'true') return; toggle(); refresh(); toTop(); };
  host.append(b);
  return () => { const c = count(), on = isOn(); n.textContent = c; b.setAttribute('aria-pressed', on); b.setAttribute('aria-disabled', !c && !on); };
};
/* After a filter changes far down the page, go back to the first result */
const toTop = force => {
  const y = document.querySelector('main').getBoundingClientRect().top + scrollY - (getComputedStyle($('bar')).position === 'sticky' ? $('bar').offsetHeight + ($('shelf').classList.contains('pulled') ? $('shelf').offsetHeight : 0) : 0);
  if (force || scrollY > y) scrollTo({ top: y, behavior: 'instant' });
};
const flip = (set, v) => set.has(v) ? set.delete(v) : set.add(v);
const facets = [];
const buildFacets = () => {
  const row = (name, list) => {
    const g = make('div', 'group'), chips = make('div', 'chips'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', name);
    g.append(make('span', 'label', name), chips); $('shelf').append(g);
    for (const t of list) facets.push(facet(chips, t, () => f.tags.has(t), () => flip(f.tags, t), () => shown.filter(d => d.tags.includes(t)).length));
    return chips;
  };
  for (const [name, list] of Object.entries(GROUPS)) row(name, list.map(t => t[0]));
  const other = [...new Set(book.flatMap(d => d.tags))].filter(t => !TAG.has(t)); if (other.length) row('Other', other);
  const mine = row('Yours', []);
  facets.push(facet(mine, 'Saved', () => f.saved, () => { f.saved = !f.saved; }, () => saved.size));
  mine.firstChild.classList.add('kept');
};
const ORDER = {
  n: (a, b) => a.n - b.n,
  title: (a, b) => a.title.localeCompare(b.title, 'en'),
  name: (a, b) => a.name.localeCompare(b.name, 'en'),
  colour: (a, b) => a.hueAt - b.hueAt || a.n - b.n
};
let lastOrder = '';
const refresh = () => {
  shown = book.filter(d => passes(d)).sort(ORDER[f.sort]);
  const list = $('list'), on = new Set(shown);
  for (const d of book) d.el.hidden = !on.has(d);
  if (lastOrder !== f.sort) { list.append(...[...book].sort(ORDER[f.sort]).map(d => d.el)); lastOrder = f.sort; }
  list.className = f.view;
  facets.forEach(u => u());
  const filtered = f.q || f.tags.size || f.saved;
  $('clear').hidden = !filtered;
  $('copyall').hidden = !(f.saved && shown.length);
  $('copyall').textContent = shown.length === 1 ? 'Copy this one' : `Copy these ${shown.length}`;
  const side = f.tags.size + f.saved;
  $('more').textContent = side ? `Tags (${side})` : 'Tags';
  $('count').textContent = shown.length ? `${shown.length} of ${book.length} scenarios`
    : f.saved && !saved.size ? 'Nothing saved yet. Pull the ribbon on any scenario to keep it here.'
    : 'No scenario matches. Clear the filters or try another word.';
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === f.view));
  highlight(); edge.sync(); writeUrl();
};
const highlight = () => {
  if (!window.Highlight || !CSS.highlights) return;
  CSS.highlights.delete('found');
  const words = f.q.length > 1 && !/^\d+$/.test(f.q) ? f.q.split(/\s+/).filter(w => w.length > 1) : [];
  if (!words.length) return;
  const ranges = [];
  for (const d of shown) {
    const walk = document.createTreeWalker(d.el.querySelector('.say'), NodeFilter.SHOW_TEXT);
    for (let node; (node = walk.nextNode());) {
      const s = fold(node.data);
      for (const w of words) for (let i = s.indexOf(w); i > -1; i = s.indexOf(w, i + w.length)) {
        const r = new Range(); r.setStart(node, i); r.setEnd(node, i + w.length); ranges.push(r);
      }
    }
  }
  if (ranges.length) CSS.highlights.set('found', new Highlight(...ranges));
};
const clearAll = () => { f.q = ''; $('q').value = ''; f.tags.clear(); f.saved = false; };

/* Filters live in the address, so a filtered page can be linked to */
const writeUrl = () => {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.tags.size) p.set('tags', [...f.tags].join(','));
  if (f.saved) p.set('saved', '1');
  if (f.sort !== 'n') p.set('order', f.sort);
  if (f.view !== 'wall') p.set('view', f.view);
  const s = p.toString().replace(/%2C/g, ',');
  try { history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } catch (e) {}
};
const readUrl = () => {
  const p = new URLSearchParams(location.search), list = k => (p.get(k) || '').split(',').filter(Boolean);
  f.q = fold((p.get('q') || '').trim()); $('q').value = p.get('q') || '';
  /* Older links used setting= and tone=. Whatever still exists as a tag keeps working. */
  const known = new Map([...TAG.keys(), ...book.flatMap(d => d.tags)].map(t => [t.toLowerCase(), t]));
  known.set('spicy', 'Smut'); known.set('period', 'Historical');
  f.tags = new Set([...list('tags'), ...list('setting'), ...list('tone')].map(t => known.get(t.toLowerCase())).filter(Boolean));
  f.saved = p.has('saved');
  if (ORDER[p.get('order')]) f.sort = p.get('order');
  if (p.get('view') === 'text') f.view = 'text';
  $('sort').value = f.sort;
};

/* ---------- the painted edge ----------
   Every picture is one page of a closed book, dyed in its own colour and seen from the side.
   The open page lies in the middle. A closed page is never thinner than `thin`, however many there are, so each one can be hit;
   whatever does not fit runs on past the window. Pointing at a page lifts it out and moves nothing else.
   The narrow strip underneath (#map) always shows the whole book. Filtering makes the book thinner. */
const edge = (() => {
  const host = $('edge'), cv = host.querySelector('canvas'), ctx = cv.getContext('2d'), leaf = $('leaf').firstElementChild;
  const map = $('map'), mcv = map.querySelector('canvas'), mctx = mcv.getContext('2d'), mapBase = make('canvas');
  const RIBBON = 30, CELL = [40, 300], PER_ROW = 200;      /* edge.webp: one cell per picture, 200 to a row (see tools/refresh.py) */
  const TICKS = 9;                                         /* room under the map for the saved marks */
  const strip = new Image();
  let pages = [], W = 0, H = 0, pageW = 0, dpr = 1, side = 0, thin = 22, closed = 22, fits = false;
  let pos = 0, target = null, hover = null, raf = 0, open = 0, ride = null, last = 0, rects = [], box = [], lead = null, mapStale = true;
  const lifted = new Map();                                /* pages lifted out by the pointer, and how far (0 to 1) */
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* How wide a page stands open at distance d from the reading position, and the running total of that */
  const fan = d => 1 / (1 + Math.pow(Math.abs(d) * (W < 700 ? 2.3 : 1.5), 2.2));
  const FINE = 32; let total = [];
  const area = d => { const a = Math.min(Math.abs(d) * FINE, total.length - 1.001), i = Math.floor(a); return Math.sign(d) * (total[i] + (total[i + 1] - total[i]) * (a - i)); };

  /* Page widths for a given reading position; pos runs from 0 to the number of pages */
  const layout = at => {
    let n = 0; for (const p of pages) n += p.m;
    const c = open / (2 * area(.5)), s = c * (area(n - at) + area(at));
    const b = n - s < 1e-6 ? pageW : clamp((W - pageW * s) / (n - s), thin, pageW), x = d => b * d + (pageW - b) * c * area(d);
    const l = x(-at), r = x(n - at);
    closed = b; fits = r - l <= W + 1;
    const shift = fits ? (W - l - r) / 2 : clamp(W / 2, W - r, -l);
    let u = 0, from = l;
    return pages.map(p => { const k = p.m * fan(u + p.m / 2 - at) * open; u += p.m; const to = x(u - at), o = { x: shift + from, w: to - from, k }; from = to; return o; });
  };
  const centre = p => { let u = 0; for (const q of pages) { if (q === p) return u + q.m / 2; u += q.m; } return u; };
  const pageAt = at => { let u = 0, found = null; for (const p of pages) { u += p.m; if (p.to) { found = p; if (u >= at) break; } } return found; };
  const picture = p => {
    if (!p.pic) { p.pic = new Image(); p.pic.onload = wake; p.pic.src = thumb(p.d.n); }
    return p.pic.complete && p.pic.naturalWidth ? p.pic : null;
  };
  const sharp = p => {
    if (H * dpr < 460 || !TINTS[p.d.n]) return null;
    if (!p.big) { p.big = new Image(); p.big.onload = wake; p.big.src = pic(p.d.n); }
    return p.big.complete && p.big.naturalWidth ? p.big : null;
  };

  const draw = now => {
    raf = 0;
    const dt = Math.min(50, now - last || 16); last = now;
    const ease = 1 - Math.pow(.0012, dt / 260); let busy = false;
    for (const p of pages) if (p.m !== p.to) { p.m += (p.to - p.m) * (calm.matches ? 1 : ease); if (Math.abs(p.to - p.m) < .004) p.m = p.to; busy = mapStale = true; }
    const goal = target ? centre(target) : 0; let speed = 0;
    if (ride) {
      const t = Math.min(1, (now - ride.t0) / ride.ms), e = 1 - Math.pow(1 - t, 4), next = ride.from + (goal - ride.from) * e;
      speed = Math.abs(next - pos) / dt; pos = next; busy = true;
      if (t === 1) { const done = ride.done; ride = null; done && setTimeout(done, 160); }
    } else if (!loose) {
      const step = (goal - pos) * (calm.matches ? 1 : 1 - Math.pow(.0009, dt / 420));
      pos += step; if (Math.abs(goal - pos) < .003) pos = goal; else busy = true;
      speed = Math.max(0, Math.abs(step) / dt - .03);
    }
    const want = calm.matches ? 1 : Math.max(.25, 1 - speed * 6);     /* pages stay nearly shut while the book is riffled */
    open += (want - open) * (calm.matches ? 1 : Math.min(1, dt / 130)); if (Math.abs(want - open) > .003) busy = true; else open = want;
    if (hover && !lifted.has(hover)) lifted.set(hover, 0);
    for (const [p, q] of lifted) {
      const to = p === hover ? 1 : 0, v = Math.abs(to - q) < .01 || calm.matches ? to : q + (to - q) * Math.min(1, dt / 55);
      if (v !== to) busy = true; if (v || to) lifted.set(p, v); else lifted.delete(p);
    }
    paint(speed);
    if (busy) wake();
  };
  /* One page: its slice of the painted edge, with the real picture faded in over it */
  const drawPage = (c, p, x, w, h, show, crisp) => {
    const cell = TINTS[p.d.n];
    if (cell && strip.complete && strip.naturalWidth) {
      const sw = Math.min(CELL[0], w / h * CELL[1]), sh = c === ctx ? CELL[1] : Math.min(CELL[1], sw * h / w);
      c.drawImage(strip, cell[2] % PER_ROW * CELL[0] + (CELL[0] - sw) / 2, Math.floor(cell[2] / PER_ROW) * CELL[1] + (CELL[1] - sh) * .2, sw, sh, x, 0, w, h);
    } else { c.fillStyle = `oklch(.52 ${Math.min(.16, p.d.c * 1.2)} ${p.d.h})`; c.fillRect(x, 0, w, h); }
    if (show <= 0) return;
    const im = (crisp && sharp(p)) || picture(p); if (!im) return;
    const iw = im.naturalWidth, ih = im.naturalHeight, sw = Math.min(iw, w / h * ih);
    c.globalAlpha = Math.min(1, show); c.drawImage(im, (iw - sw) / 2, 0, sw, ih, x, 0, w, h); c.globalAlpha = 1;
  };
  const bookmark = ({ x, w, y, h }, gold) => {              /* ribbons of saved pages hang out of the book */
    const rw = clamp(w * .5, 5, 13), rx = x + w / 2 - rw / 2, foot = y + h;
    ctx.fillStyle = gold; ctx.beginPath(); ctx.moveTo(rx, foot); ctx.lineTo(rx + rw, foot); ctx.lineTo(rx + rw, foot + 22); ctx.lineTo(rx + rw / 2, foot + 16); ctx.lineTo(rx, foot + 22); ctx.fill();
  };
  const paint = speed => {
    rects = layout(pos); box = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H + RIBBON);
    const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold');
    let best = 0, u = 0; lead = null;
    /* Closed pages stand a little shorter and swell towards the open one, like a wave */
    const shape = new Path2D();
    pages.forEach((p, i) => {
      const { x, w, k } = rects[i], off = (u + p.m / 2 - pos) / (W < 700 ? 22 : 15); u += p.m;
      if (w < .05 || x > W || x + w < 0) return;
      const x0 = Math.round(x * dpr) / dpr, x1 = Math.round((x + w) * dpr) / dpr, full = Math.max(1 / dpr, x1 - x0);
      const ww = full > 4 ? full - Math.min(6, 1 + full * .04) : full;
      const lift = Math.max(Math.min(1, k * 1.15), Math.min(1, w / pageW * 1.2), .55 / (1 + off * off)), hh = H * (.7 + .3 * lift);
      box[i] = { x: x0, w: ww, y: (H - hh) / 2, h: hh };
      shape.roundRect(x0, (H - hh) / 2, ww, hh, full > 4 ? Math.min(14, ww / 2.6) : 0);
      if (k >= best) { best = k; lead = i; }
    });
    ctx.save(); ctx.clip(shape);
    pages.forEach((p, i) => {
      if (!box[i]) return; const { w, k } = rects[i], wide = w / pageW;   /* with few pages left, every one is shown in full */
      drawPage(ctx, p, box[i].x, box[i].w, H, speed < .05 ? Math.max((k - .02) / .2, (wide - .2) / .12) : 0, p === target && k > .9);
    });
    ctx.restore();
    pages.forEach((p, i) => { if (box[i] && p.m > .5 && saved.has(p.d.n)) bookmark(box[i], gold); });
    for (const [p, q] of [...lifted].sort((a, b) => a[1] - b[1])) {
      const i = pages.indexOf(p), b = box[i], mid = box[lead]; if (!b || !q || i === lead) continue;
      const w = Math.max(b.w, b.w + (Math.min(pageW * .66, W * .4) - b.w) * q), h = Math.max(b.h, b.h + (H * .95 - b.h) * q);
      let lo = 4, hi = W - 4 - w; if (rects[lead].k > .6) { if (i < lead) hi = Math.min(hi, mid.x - 5 - w); else lo = Math.max(lo, mid.x + mid.w + 5); }
      const o = { x: hi < lo ? b.x : clamp(b.x + b.w / 2 - w / 2, lo, hi), w, y: (H - h) / 2, h };
      ctx.save(); ctx.beginPath(); ctx.roundRect(o.x, o.y, w, h, Math.min(14, w / 2.6));
      ctx.shadowColor = `rgba(0,0,0,${.5 * q})`; ctx.shadowBlur = 16 * dpr; ctx.fillStyle = '#222'; ctx.fill(); ctx.shadowColor = 'transparent';
      ctx.clip(); drawPage(ctx, p, o.x, w, H, q); ctx.restore();
      if (saved.has(p.d.n)) bookmark(o, gold);
      box[i] = o;
    }
    const at = hover && box[pages.indexOf(hover)] ? pages.indexOf(hover) : lead;
    if (at != null) {
      label(pages[at].d);
      leaf.style.transform = `translateX(${Math.round(Math.max(side, Math.min(W - leaf.offsetWidth - side, box[at].x)))}px)`;
    }
    leaf.style.visibility = at == null ? 'hidden' : '';
    paintMap(gold);
  };

  /* The whole book in one strip. The bright part is what the wheel shows now, gold marks are saved pages. */
  const paintMap = gold => {
    const w = mcv.width / dpr, h = mcv.height / dpr, tall = h - TICKS; if (w < 1) return;
    map.classList.toggle('idle', fits); if (fits) return;
    let n = 0; for (const p of pages) n += p.m;
    if (mapStale) {
      mapStale = false; mapBase.width = mcv.width; mapBase.height = mcv.height;
      const c = mapBase.getContext('2d'); c.scale(dpr, dpr); let u = 0;
      for (const p of pages) { const x0 = Math.floor(u / n * w * dpr) / dpr, x1 = Math.floor((u + p.m) / n * w * dpr) / dpr; u += p.m; if (x1 > x0) drawPage(c, p, x0, x1 - x0, tall, 0); }
    }
    let u = 0, a = null, b = 0, at = 0;
    pages.forEach((p, i) => {
      const { x, w: pw } = rects[i];
      if (pw > .05 && x < W && x + pw > 0) { if (a == null) a = u + p.m * Math.max(0, -x) / pw; b = u + p.m * Math.min(1, (W - x) / pw); }
      if (i === lead) at = u + p.m / 2; u += p.m;
    });
    const xa = a / n * w, xb = b / n * w, ink = getComputedStyle(host).color;
    const cut = (x, wd, r) => { mctx.beginPath(); mctx.roundRect(x, 0, wd, tall, r); };
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0); mctx.clearRect(0, 0, w, h);
    const lay = () => mctx.drawImage(mapBase, 0, 0, w, h);
    mctx.save(); cut(0, w, 8); mctx.clip(); mctx.globalAlpha = .38; lay(); mctx.restore();
    mctx.save(); cut(xa, xb - xa, 8); mctx.clip(); lay(); mctx.restore();
    mctx.strokeStyle = ink; mctx.lineWidth = 2; mctx.beginPath(); mctx.roundRect(xa + 1, 1, Math.max(4, xb - xa - 2), tall - 2, 7); mctx.stroke();
    mctx.fillStyle = ink; mctx.beginPath(); mctx.roundRect(clamp(at / n * w - 2, 0, w - 4), 0, 4, tall, 2); mctx.fill();
    mctx.fillStyle = gold; u = 0; const tick = clamp(w / n * .6, 1.5, 6);
    for (const p of pages) { if (p.m > .5 && saved.has(p.d.n)) mctx.fillRect((u + p.m / 2) / n * w - tick / 2, h - 5, tick, 4); u += p.m; }
  };

  let labelled;
  const label = d => {
    if (labelled === d) return; labelled = d;
    leaf.href = '#s' + d.n; leaf.firstChild.textContent = d.title; leaf.lastChild.textContent = whoLine(d);
    dye(host.parentNode, d); dye($('bar'), d); dye($('shelf'), d);             /* the page is lit by the open picture */
  };
  const wake = () => { if (!raf) { raf = requestAnimationFrame(draw); } };
  const live = () => pages.filter(p => p.to);
  const say = () => {
    const l = live(), i = l.indexOf(target); $('e-prev').disabled = i < 1; $('e-next').disabled = i < 0 || i === l.length - 1;
    if (!target) return;
    host.setAttribute('aria-valuemax', l.length || 1); host.setAttribute('aria-valuenow', i + 1);
    host.setAttribute('aria-valuetext', `${target.d.title}, ${target.d.name}`);
  };
  const aim = p => { hover = null; if (p && p !== target) { target = p; say(); } wake(); };
  const step = by => { if (ride) return; const l = live(); aim(l[clamp(l.indexOf(target) + by, 0, l.length - 1)]); };
  const size = () => {
    const r = host.getBoundingClientRect(); W = r.width; H = r.height - RIBBON; pageW = H * 2 / 3; dpr = Math.min(2, devicePixelRatio || 1);
    thin = W < 700 ? 16 : 22; side = parseFloat(getComputedStyle(document.querySelector('.head')).paddingLeft);
    total = [0]; for (let i = 1; i <= 80 * FINE; i++) total[i] = total[i - 1] + (fan((i - 1) / FINE) + fan(i / FINE)) / 2 / FINE;
    cv.width = Math.round(W * dpr); cv.height = Math.round(r.height * dpr);
    mcv.width = Math.round(map.clientWidth * dpr); mcv.height = Math.round(map.clientHeight * dpr); mapStale = true; wake();
  };

  /* Pointing lifts a page out */
  const at = e => e.clientX - host.getBoundingClientRect().left;
  const pageUnder = x => pages[rects.findIndex(r => r.w > .05 && x >= r.x && x < r.x + r.w)] || null;
  const point = p => {
    if (p === hover) return; hover = p && p.to ? p : null; wake();
    if (hover) { const i = pages.indexOf(p); for (let j = i - 4; j <= i + 4; j++) if (pages[j]) picture(pages[j]); }   /* have the next few ready */
  };
  host.addEventListener('pointerleave', e => { if (!leaf.contains(e.relatedTarget)) point(null); });
  leaf.addEventListener('pointerleave', e => { if (!host.contains(e.relatedTarget)) point(null); });

  /* Dragging turns the wheel, and so does scrolling sideways */
  let held = null, loose = false, dragged = false, rolling, notch = 0;
  const drift = to => { hover = null; pos = clamp(to, .5, Math.max(.5, live().length - .5)); const p = pageAt(pos); if (p !== target) { target = p; say(); } wake(); };
  host.addEventListener('pointermove', e => {
    if (ride) return;
    if (!held) { if (e.pointerType === 'mouse') point(pageUnder(at(e))); return; }
    if (!held.drag) {
      if (fits || Math.abs(e.clientX - held.x) < 7) return;
      held.drag = loose = true; held.x = e.clientX; held.pos = pos; host.classList.add('held');
    }
    held.v = held.v * .6 + (e.clientX - held.px) / Math.max(1, e.timeStamp - held.pt) * .4; held.px = e.clientX; held.pt = e.timeStamp;
    drift(held.pos - (e.clientX - held.x) / closed);
  });
  host.addEventListener('pointerdown', e => {
    dragged = false; if (ride || e.button) return;
    held = { x: e.clientX, px: e.clientX, pt: e.timeStamp, pos, v: 0, drag: false };
    try { host.setPointerCapture(e.pointerId); } catch (err) {}
  });
  const letGo = e => {
    if (!held) return; dragged = held.drag; loose = false; host.classList.remove('held');
    if (held.drag && e.timeStamp - held.pt < 90) step(-Math.round(held.v * 240 / closed));     /* a flick keeps going, a careful stop stays put */
    held = null; wake();
  };
  host.addEventListener('pointerup', letGo); host.addEventListener('pointercancel', letGo);
  host.addEventListener('wheel', e => {
    if (ride || e.ctrlKey) return;
    if (e.shiftKey) {                                                                          /* one notch, one page; smooth wheels add up to a notch */
      e.preventDefault(); const d = (e.deltaX || e.deltaY) * (e.deltaMode ? 33 : 1);
      notch = notch * d < 0 ? d : notch + d; if (Math.abs(notch) >= 80) { step(Math.sign(notch)); notch = 0; }
      return;
    }
    if (fits || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;                              /* up and down still scrolls the page */
    e.preventDefault(); loose = true; drift(pos + e.deltaX * (e.deltaMode ? 24 : 1) / closed);
    clearTimeout(rolling); rolling = setTimeout(() => { loose = false; wake(); }, 130);
  }, { passive: false });
  host.addEventListener('click', e => {
    if (dragged) { dragged = false; return; }
    if (ride) return;
    const hit = e.detail === 0 ? target : hover || pageUnder(at(e)); if (!hit) return;
    /* A page that can be seen opens; on a touch screen a closed one comes to the middle first */
    if (hit === hover || hit === target || rects[pages.indexOf(hit)].k > .5 || rects[pages.indexOf(hit)].w > pageW * .6) return reader.open(hit.d, plate(hit));
    aim(hit);
  });
  host.addEventListener('keydown', e => {
    const n = live().length, by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -n, End: n }[e.key];
    if ((e.key === 'Enter' || e.key === ' ') && target) { e.preventDefault(); return reader.open(target.d, plate(target)); }
    if (by) { e.preventDefault(); e.stopPropagation(); step(by); }
  });
  leaf.addEventListener('click', e => { if (plainClick(e) && labelled) { e.preventDefault(); reader.open(labelled, plate(pages.find(p => p.d === labelled))); } });

  /* The buttons turn one page, or keep turning while they are held down */
  for (const [id, by] of [['e-prev', -1], ['e-next', 1]]) {
    const b = $(id); let timer, ran = false;
    const stop = () => { clearTimeout(timer); clearInterval(timer); };
    b.addEventListener('pointerdown', e => { if (e.button) return; ran = false; stop(); timer = setTimeout(() => { ran = true; timer = setInterval(() => b.disabled ? stop() : step(by), 110); }, 380); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, stop);
    b.addEventListener('click', e => { if (!ran || !e.detail) step(by); ran = false; });
  }
  /* The map jumps anywhere in the book */
  const jump = e => { if (ride) return; const r = map.getBoundingClientRect(); let n = 0; for (const p of pages) n += p.m; aim(pageAt(clamp((e.clientX - r.left) / r.width, 0, 1) * n)); };
  map.addEventListener('pointerdown', e => { if (e.button) return; try { map.setPointerCapture(e.pointerId); } catch (err) {} jump(e); });
  map.addEventListener('pointermove', e => { if (e.buttons & 1) jump(e); });

  /* A real picture laid over the page, so it can travel into the reader */
  const plate = p => {
    const b = p && box[pages.indexOf(p)]; if (!b || b.w < 60) return null;
    const im = make('img'); im.src = thumb(p.d.n); im.alt = '';
    im.style.cssText = `position:absolute;top:${b.y}px;left:${b.x}px;width:${b.w}px;height:${b.h}px;object-fit:cover;border-radius:14px;pointer-events:none`;
    host.append(im); im.temporary = true; return im;
  };

  return {
    start() {
      pages = [...book].sort(ORDER.colour).map(d => ({ d, m: 1, to: 1 }));
      strip.onload = () => { mapStale = true; wake(); }; strip.src = 'assets/edge.webp';
      const ro = new ResizeObserver(size); ro.observe(host); ro.observe(map); size();
      const i = Math.floor(pages.length * (.18 + Math.random() * .64)); target = pages[i]; pos = Math.max(0, i - 14); say();
    },
    sync() {
      const on = new Set(shown); let any = false;
      for (const p of pages) { p.to = on.has(p.d) ? 1 : 0; any = any || p.to; }
      if (hover && !hover.to) hover = null;
      if (!target || !target.to) {
        const i = pages.indexOf(target); let best = null, gap = 1e9;
        pages.forEach((p, j) => { if (p.to && Math.abs(j - i) < gap) { gap = Math.abs(j - i); best = p; } });
        target = best;
      }
      say(); wake();
    },
    resort() { pages.sort((a, b) => ORDER.colour(a.d, b.d)); mapStale = true; say(); wake(); },
    follow(d) { const p = pages.find(p => p.d === d); if (p && p.to) aim(p); },
    step,
    visible() { const r = host.getBoundingClientRect(); return r.bottom > 160 && r.top < innerHeight - 160; },
    riffle(d, done) {
      const p = pages.find(p => p.d === d); if (!p || !p.to || calm.matches) { aim(p); return done(null); }
      target = p; hover = null; say(); const gap = Math.abs(centre(p) - pos);
      ride = { from: pos, t0: performance.now(), ms: 700 + 5 * gap, done: () => done(plate(p)) }; wake();
    }
  };
})();

/* ---------- the reader ---------- */
const plainClick = e => !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
const reader = (() => {
  const box = $('reader'); let pushed = false, from = null;
  const beside = step => {
    if (!current) return null; const l = shown.includes(current) ? shown : [...book].sort(ORDER[f.sort]);
    return l.length > 1 ? l[(l.indexOf(current) + step + l.length) % l.length] : null;
  };
  const fill = d => {
    current = d; dye(box, d); box.classList.add('dyed');
    $('r-title').textContent = d.title; $('r-who').textContent = whoLine(d);
    story($('r-text'), d.text); $('r-file').textContent = `Picture ${d.n}: ${d.file}`;
    const im = $('r-img'); im.parentNode.style.backgroundImage = `url(${thumb(d.n)})`; im.src = pic(d.n); im.alt = `Picture ${d.n}: ${d.name}`;
    tip.hide(); $('r-tags').replaceChildren(...d.tags.map(t => { const b = tagButton('tag', t); b.onclick = () => onlyTag(t); return b; }));
    markSaved(d);
    for (const [id, step, word] of [['r-prev', -1, 'Previous'], ['r-next', 1, 'Next']]) {
      const n = beside(step), b = $(id); b.disabled = !n; if (!n) continue;
      b.setAttribute('aria-label', `${word}: ${n.title}`); b.title = n.title;
      b.style.setProperty('--th', n.h); b.style.setProperty('--tc', n.c); b.firstElementChild.style.backgroundImage = `url(${thumb(n.n)})`;
      new Image().src = pic(n.n);
    }
    document.title = `${d.title} | Bot scenario book`;
    box.querySelector('.page').scrollTop = 0; box.querySelector('.spread').scrollTop = 0;
  };
  const travel = (src, dst, change) => {
    if (!document.startViewTransition || calm.matches || !src) { change(); if (src && src.temporary) src.remove(); return; }
    src.style.viewTransitionName = 'plate';
    const t = document.startViewTransition(() => {
      src.style.viewTransitionName = ''; change();
      const to = dst(); if (to) { to.style.viewTransitionName = 'plate'; }
      if (src.temporary) src.remove();
    });
    const end = () => { const to = dst(); if (to) to.style.viewTransitionName = ''; };
    t.ready.catch(() => {}); t.finished.then(end, end);
  };
  /* Zooming with a touchpad. The card does this itself, because some browsers will not let you move around a zoomed
     page while a card is open. Pinch to zoom, two fingers to move; at the top or bottom edge the text scrolls on. */
  const zoom = (() => {
    const MOST = 5, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)); let z = 1, x = 0, y = 0, z0 = 1, homeY = null;
    const native = () => !!window.visualViewport && visualViewport.scale > 1.01;               /* zoomed by the browser: before opening, or by touch */
    const apply = () => {
      if (z < 1.02) z = 1;
      x = clamp(x, box.offsetWidth * (1 - z), 0); y = clamp(y, box.offsetHeight * (1 - z), 0);
      box.style.transformOrigin = '0 0'; box.style.transform = z === 1 ? '' : `translate(${x}px,${y}px) scale(${z})`;
      tip.hide();
    };
    const to = (next, cx, cy) => { next = clamp(next, 1, MOST); x = cx - (cx - x) * next / z; y = cy - (cy - y) * next / z; z = next; apply(); };
    const reset = () => { z = 1; x = y = 0; apply(); };

    box.addEventListener('wheel', e => {
      if (native()) return;
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1;
      if (e.ctrlKey) { e.preventDefault(); return to(z * Math.exp(-clamp(e.deltaY * unit, -30, 30) * .01), e.clientX, e.clientY); }   /* a pinch arrives as ctrl and scroll */
      if (z === 1) return;
      e.preventDefault();
      const flip = e.shiftKey && !e.deltaX, dx = (flip ? e.deltaY : e.deltaX) * unit, dy = (flip ? 0 : e.deltaY) * unit, want = y - dy;
      x -= dx; y = want; apply();
      const rest = y - want, pane = rest && [e.target.closest('.page'), e.target.closest('.spread')].find(p => p && p.scrollHeight > p.clientHeight + 1);
      if (pane) pane.scrollTop += rest / z;
    }, { passive: false });
    /* Safari on a Mac reports a pinch in its own way. Touch screens keep the browser's own zoom. */
    if (!navigator.maxTouchPoints) {
      box.addEventListener('gesturestart', e => { if (!native()) { e.preventDefault(); z0 = z; } });
      box.addEventListener('gesturechange', e => { if (!native()) { e.preventDefault(); to(z0 * e.scale, e.clientX, e.clientY); } });
      box.addEventListener('gestureend', e => { if (!native()) e.preventDefault(); });
    }
    /* Tabbing to a button outside the view brings it in */
    box.addEventListener('focusin', e => {
      if (z === 1 || e.target.matches('.page') || !e.target.matches(':focus-visible')) return;
      const b = e.target.getBoundingClientRect(), pull = (a, c, size) => a < 16 ? 16 - a : c > size - 16 ? size - 16 - c : 0;
      x += pull(b.left, b.right, box.offsetWidth); y += pull(b.top, b.bottom, box.offsetHeight); apply();
    });
    addEventListener('resize', () => { if (z > 1) apply(); });

    /* When the browser itself is zoomed in, lift the scroll lock so it can move, and put the page behind back after */
    const unlock = () => {
      const on = box.open && native(), root = document.documentElement;
      if (on && homeY === null) homeY = scrollY;
      root.classList.toggle('zoomed', on);
      if (!on && homeY !== null) { scrollTo({ top: homeY, behavior: 'instant' }); homeY = null; }
    };
    if (window.visualViewport) visualViewport.addEventListener('resize', unlock);
    return { reset, unlock, native };
  })();

  const onScreen = el => { const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; };

  const open = (d, src, push = true) => {
    if (box.open) return turnTo(d, 0);
    from = document.activeElement;
    if (push) { try { history.pushState({ reader: 1 }, '', '#s' + d.n); pushed = true; } catch (e) { pushed = false; } }
    travel(src, () => $('r-img').parentNode, () => { fill(d); zoom.reset(); box.showModal(); box.querySelector('.spread').scrollTop = 0; zoom.unlock(); });
  };
  const hide = () => {
    if (!box.open || !current) return;
    const d = current, dst = () => !d.el.hidden && onScreen(d.img) ? d.img.parentNode : null;
    current = null; document.title = 'Bot scenario book'; edge.follow(d);
    if (!d.el.hidden && !edge.visible() && !onScreen(d.el)) d.el.scrollIntoView({ block: 'center', behavior: 'instant' });
    travel($('r-img').parentNode, dst, () => {
      box.close(); zoom.reset(); zoom.unlock();
      const back = d.el.hidden || edge.visible() ? from : d.el.querySelector('.shot');
      if (back && back.isConnected) back.focus({ preventScroll: true });
    });
  };
  const close = () => {
    if (pushed) { pushed = false; history.back(); hide(); }
    else { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} hide(); }
  };
  const turnTo = (d, dir) => {
    if (!d || d === current) return;
    try { history.replaceState(history.state, '', '#s' + d.n); } catch (e) {}
    fill(d);
    if (!calm.matches && dir) {
      $('r-img').animate([{ transform: `translateX(${dir * 9}%)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
      $('r-title').animate([{ transform: `translateX(${dir * 26}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  };
  const turn = step => turnTo(beside(step), step);

  $('r-prev').onclick = () => turn(-1); $('r-next').onclick = () => turn(1); $('r-close').onclick = close;
  $('r-save').onclick = () => toggleSave(current);
  $('r-copy').onclick = () => copy(asText(current), me ? `Copied, with ${USER} left in` : 'Copied');
  $('r-link').onclick = () => copy(location.href.split(/[?#]/)[0] + '#s' + current.n, 'Link copied');
  $('r-card').onclick = () => {
    const d = current, card = { spec: 'chara_card_v2', spec_version: '2.0', data: {
      name: d.name, description: '', personality: '', scenario: d.text, first_mes: '', mes_example: '',
      creator_notes: `${d.title}. Age: ${d.age}.`, system_prompt: '', post_history_instructions: '', alternate_greetings: [],
      tags: d.tags, creator: '', character_version: '', extensions: {} } };
    const a = make('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(card, null, 2)], { type: 'application/json' }));
    a.download = `${pad(d.n)}-${fold(d.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Card downloaded');
  };
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });

  let sx = 0, sy = 0, swiping = false;
  box.addEventListener('touchstart', e => { swiping = e.touches.length === 1; sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (swiping && !zoom.native() && !String(getSelection()) && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) turn(dx < 0 ? 1 : -1);
  }, { passive: true });

  const sync = () => {
    const m = /^#s(\d+)$/.exec(location.hash), d = m && book.find(b => b.n === +m[1]);
    if (d) { box.open ? turnTo(d, 0) : (pushed = false, open(d, null, false)); } else if (box.open) { pushed = false; hide(); }
  };
  addEventListener('popstate', sync);
  return { open, close, turn, sync, get isOpen() { return box.open; } };
})();

const surprise = () => {
  const pool = shown.filter(d => d !== current); if (!pool.length) return;
  const d = pool[Math.floor(Math.random() * pool.length)];
  if (reader.isOpen) return reader.open(d);
  if (edge.visible()) edge.riffle(d, plate => reader.open(d, plate)); else reader.open(d);
};

/* ---------- controls ---------- */
$('list').addEventListener('click', e => {
  const a = e.target.closest('a[href^="#s"]'); if (!a || !plainClick(e)) return;
  e.preventDefault(); const d = book.find(b => b.n === +a.closest('.entry').dataset.n); reader.open(d, d.img.parentNode);
});
let typing;
$('q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => { f.q = fold($('q').value.trim()); refresh(); toTop(); }, 90); });
$('sort').onchange = () => { f.sort = $('sort').value; refresh(); toTop(); };
document.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { f.view = b.dataset.view; refresh(); toTop(); }; });
$('surprise').onclick = surprise;
$('clear').onclick = () => { clearAll(); refresh(); toTop(); $('q').focus({ preventScroll: true }); };
$('copyall').onclick = () => copy(shown.map(asText).join('\n\n\n'), `Copied ${shown.length}`);
/* The shelf of tags lies under the search bar and scrolls away with the page. The Tags button pulls it back down
   from anywhere, or puts it away. On small screens it starts closed and brings the other controls with it. */
const small = matchMedia('(max-width:820px)');
const shelfShown = () => { const r = $('shelf').getBoundingClientRect(); return r.height > 0 && r.bottom > $('bar').getBoundingClientRect().bottom + 24; };
const sayShelf = () => $('more').setAttribute('aria-expanded', small.matches ? $('panel').classList.contains('open') : shelfShown());
const pullShelf = on => {
  const bar = $('bar'), stuck = bar.getBoundingClientRect().top <= 0;
  /* Far down the page the shelf only slides out of sight; near its own place it folds away */
  const far = !small.matches && document.querySelector('main').getBoundingClientRect().top <= bar.getBoundingClientRect().bottom;
  $('shelf').classList.toggle('pulled', on); $('shelf').classList.toggle('shut', !on && !far); $('panel').classList.toggle('open', on); sayShelf();
  /* On a phone the tags open below the wheel, often under the bottom of the screen, so bring them up */
  if (on && small.matches && !stuck) scrollTo({ top: document.querySelector('header').offsetHeight, behavior: calm.matches ? 'instant' : 'smooth' });
  if (!on && stuck) requestAnimationFrame(() => requestAnimationFrame(() => { const y = bar.getBoundingClientRect().top; if (y > 0) scrollBy({ top: y, behavior: 'instant' }); }));
};
$('more').onclick = () => pullShelf(small.matches ? !$('panel').classList.contains('open') : !shelfShown());
new ResizeObserver(() => document.documentElement.style.setProperty('--bar', $('bar').offsetHeight + 'px')).observe($('bar'));
new IntersectionObserver(sayShelf, { rootMargin: '-90px 0px 0px 0px', threshold: [0, .1] }).observe($('shelf'));
$('me').value = me;
$('me').oninput = () => { me = $('me').value.trim(); store.set('name', me); rename(); };
$('theme').onclick = () => {
  const root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark'; try { localStorage.setItem('scenario-book:theme', root.dataset.theme); } catch (e) {}
};
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select')) return;
  const k = e.key.toLowerCase();
  if (k === 'r') surprise();
  else if (reader.isOpen) {
    if (k === 'arrowleft') reader.turn(-1); else if (k === 'arrowright') reader.turn(1);
    else if (k === 's') $('r-save').click(); else if (k === 'c') $('r-copy').click(); else return;
    e.preventDefault();
  } else if (k === '/') { e.preventDefault(); $('q').focus(); }
  else if ((k === 'arrowleft' || k === 'arrowright') && edge.visible()) { e.preventDefault(); edge.step(k === 'arrowleft' ? -1 : 1); }
});

/* ---------- colours for pictures added without running tools/refresh.py ---------- */
const sample = d => new Promise(done => {
  const im = new Image(); im.onerror = done; im.onload = () => {
    try {
      const c = make('canvas'); c.width = 26; c.height = 39; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 26, 39);
      const px = x.getImageData(0, 0, 26, 39).data, bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
      const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      for (let i = 0; i < px.length; i += 4) {
        const r = lin(px[i]), g = lin(px[i + 1]), b = lin(px[i + 2]);
        const l = Math.cbrt(.4122 * r + .5363 * g + .0514 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b);
        const A = 1.978 * l - 2.4286 * m + .4506 * s, B = .0259 * l + .7828 * m - .8087 * s, C = Math.hypot(A, B), h = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
        const w = Math.max(0, C - .035) * (h > 25 && h < 82 && C < .13 ? .22 : 1), q = bins[Math.floor(h / 15) % 24]; q[0] += w; q[1] += w * A; q[2] += w * B; q[3] += w * C;
      }
      const top = bins.sort((a, b) => b[0] - a[0])[0];
      if (top[0] > .5) { d.h = Math.round((Math.atan2(top[2], top[1]) * 180 / Math.PI + 360) % 360); d.c = +(top[3] / top[0]).toFixed(3); }
      d.hueAt = hueAt(d); if (d.el) dye(d.el, d);
    } catch (e) {}
    done();
  }; im.src = pic(d.n);
});
const hueAt = d => d.c < .03 ? 1000 + d.n / 1000 : (d.h + 20) % 360;

/* ---------- open the book ---------- */
const load = async () => {
  if (location.protocol !== 'file:') { const r = await fetch('scenarios.json'); if (!r.ok) throw 0; return r.json(); }
  await new Promise((ok, no) => { const s = make('script'); s.src = 'assets/local-copy.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  return window.BOOK;
};
load().then(async list => {
  book = list.map(d => {
    d.tags = d.tags || [];
    const [h, c] = TINTS[d.n] || [8, .09], hay = fold([d.name, d.title, d.text, d.file, ...d.tags].join(' '));
    const x = { ...d, h, c, hit: q => /^\d{1,3}$/.test(q) ? String(d.n) === q : q.split(/\s+/).every(w => hay.includes(w)) };
    x.hueAt = hueAt(x); return x;
  });
  const intro = document.querySelector('.head p').firstChild; intro.data = intro.data.replace(/^\d+/, book.length);
  for (const d of book) for (const t of d.tags) uses.set(t, (uses.get(t) || 0) + 1);
  readUrl(); book.forEach(buildEntry); buildFacets(); rename(); edge.start(); refresh(); reader.sync();
  const fresh = book.filter(d => !TINTS[d.n]);
  if (fresh.length) { await Promise.all(fresh.map(sample)); edge.resort(); if (f.sort === 'colour') { lastOrder = ''; refresh(); } }
}).catch(e => { console.error(e); $('count').textContent = 'The scenarios did not load. Reload the page to try again.'; });
})();
