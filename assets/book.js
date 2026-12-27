/* Bot scenario book. Plain JavaScript, no build step.
   Scenarios come from scenarios.json, pictures from pics/NNN.webp. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
/* Tags, their icons and their hover notes live in assets/tags.js */
const GROUPS = window.TAGS || {};
const TAG = new Map(Object.values(GROUPS).flat().map(([name, icon, note]) => [name, { icon, note }]));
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
const answers = store.get('answers', {});
let me = store.get('name', '');

/* ---------- state ---------- */
let book = [], shown = [], current = null;
const f = { q: '', tags: new Set(), saved: false, answered: false, sort: 'n', view: 'wall' };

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
const asText = d => `${d.title}\n${whoLine(d)}\n${d.tags.join(', ')}\n\n${d.text}` + (answers[d.n] ? `\n\n${USER}: ${answers[d.n]}` : '');

/* The scenario paragraph, word for word. Only {{user}} gets its own element, so it can be styled or show a name. */
const story = (el, text) => {
  el.replaceChildren();
  text.split(USER).forEach((part, i) => {
    if (i) el.append(make('b', 'you', me || USER));
    if (part) el.append(part);
  });
};
const rename = () => {
  document.querySelectorAll('.you').forEach(e => { e.textContent = me || USER; });
  $('r-ask').textContent = `Your turn, ${me || USER}`;
  $('r-answer').placeholder = `Write how ${me || USER} answers. It is kept in this browser.`;
};
const dye = (el, d) => { el.style.setProperty('--h', d.h); el.style.setProperty('--c', d.c); };

/* ---------- tags ---------- */
const tagButton = (cls, t) => {
  const b = make('button', cls); b.type = 'button'; b.dataset.tag = t;
  const { icon, note } = TAG.get(t) || {};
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
  d.el.classList.toggle('saved', on); d.img.sizes = on ? '520px' : SIZES; d.ribbon.title = on ? 'Saved' : 'Save'; d.ribbon.setAttribute('aria-pressed', on);
  if (current === d) { $('r-save').setAttribute('aria-pressed', on); $('r-save').lastElementChild.textContent = on ? 'Saved' : 'Save'; }
};
const toggleSave = d => {
  saved.has(d.n) ? saved.delete(d.n) : saved.add(d.n);
  store.set('saved', [...saved]);
  const go = () => { markSaved(d); refresh(); };
  if (!$('reader').open && f.view === 'wall') morph(d.el, go); else go();
};
/* Let one tile grow or shrink smoothly while the rest of the wall settles around it */
const morph = (el, change) => {
  if (!document.startViewTransition || calm.matches) return change();
  el.style.viewTransitionName = 'plate';
  const t = document.startViewTransition(change), end = () => { el.style.viewTransitionName = ''; };
  t.ready.catch(() => {}); t.finished.then(end, end);
};

/* ---------- finding ---------- */
const passes = d => {
  if (f.q && !d.hit(f.q)) return false;
  for (const t of f.tags) if (!d.tags.includes(t)) return false;
  if (f.saved && !saved.has(d.n)) return false;
  if (f.answered && !answers[d.n]) return false;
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
  facets.push(facet(mine, 'Answered', () => f.answered, () => { f.answered = !f.answered; }, () => Object.keys(answers).length));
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
  list.className = f.view + (f.saved ? ' kept' : '');
  facets.forEach(u => u());
  const filtered = f.q || f.tags.size || f.saved || f.answered;
  $('clear').hidden = !filtered;
  $('copyall').hidden = !((f.saved || f.answered) && shown.length);
  $('copyall').textContent = shown.length === 1 ? 'Copy this one' : `Copy these ${shown.length}`;
  const side = f.tags.size + f.saved + f.answered;
  $('more').textContent = side ? `Tags (${side})` : 'Tags';
  $('count').textContent = shown.length ? `${shown.length} of ${book.length} scenarios`
    : f.saved && !saved.size ? 'Nothing saved yet. Pull the ribbon on any scenario to keep it here.'
    : f.answered && !Object.keys(answers).length ? 'No answers yet. Open a scenario and write one in the box under it.'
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
const clearAll = () => { f.q = ''; $('q').value = ''; f.tags.clear(); f.saved = f.answered = false; };

/* Filters live in the address, so a filtered page can be linked to */
const writeUrl = () => {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.tags.size) p.set('tags', [...f.tags].join(','));
  if (f.saved) p.set('saved', '1');
  if (f.answered) p.set('answered', '1');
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
  f.saved = p.has('saved'); f.answered = p.has('answered');
  if (ORDER[p.get('order')]) f.sort = p.get('order');
  if (p.get('view') === 'text') f.view = 'text';
  $('sort').value = f.sort;
};

/* ---------- the painted edge ----------
   Every picture is one page of a closed book, dyed in its own colour and seen from the side.
   Pages near the pointer fan open into the real picture. Filtering makes the book thinner. */
const edge = (() => {
  const host = $('edge'), cv = host.querySelector('canvas'), ctx = cv.getContext('2d'), leaf = $('leaf').firstElementChild;
  const RIBBON = 30, CELL = [40, 300];
  const strip = new Image();
  let pages = [], W = 0, H = 0, pageW = 0, dpr = 1, side = 0, pos = 0, target = null, raf = 0, open = 0, ride = null, last = 0, rects = [];

  const spread = d => { const s = W < 700 ? 2.3 : 1.5; return 1 / (1 + Math.pow(Math.abs(d) * s, 2.2)); };
  /* Page widths for a given reading position; pos runs from 0 to the number of pages */
  const layout = at => {
    let u = 0, sumM = 0, sumK = 0; const ks = [];
    for (const p of pages) { const k = p.m * spread(u + p.m / 2 - at) * open; u += p.m; sumM += p.m; sumK += k; ks.push(k); }
    const room = Math.min(W, pageW * sumM), b = sumM - sumK < 1e-6 ? pageW : Math.max(0, Math.min(pageW, (room - pageW * sumK) / (sumM - sumK)));
    let x = 0;
    return pages.map((p, i) => { const w = p.m * b + (pageW - b) * ks[i], r = { x, w, k: ks[i] }; x += w; return r; });
  };
  const centre = p => { let u = 0; for (const q of pages) { if (q === p) return u + q.m / 2; u += q.m; } return u; };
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
    for (const p of pages) if (p.m !== p.to) { p.m += (p.to - p.m) * (calm.matches ? 1 : ease); if (Math.abs(p.to - p.m) < .004) p.m = p.to; busy = true; }
    const goal = target ? centre(target) : 0; let speed = 0;
    if (ride) {
      const t = Math.min(1, (now - ride.t0) / ride.ms), e = 1 - Math.pow(1 - t, 4), next = ride.from + (goal - ride.from) * e;
      speed = Math.abs(next - pos) / dt; pos = next; busy = true;
      if (t === 1) { const done = ride.done; ride = null; done && setTimeout(done, 160); }
    } else if (!held) {
      const step = (goal - pos) * (calm.matches ? 1 : 1 - Math.pow(.0009, dt / 420));
      pos += step; if (Math.abs(goal - pos) < .003) pos = goal; else busy = true;
    } else busy = heldMoved;
    const want = Math.max(.25, 1 - speed * 6);            /* pages stay nearly shut while the book is riffled */
    open += (want - open) * (calm.matches ? 1 : Math.min(1, dt / 130)); if (Math.abs(want - open) > .003) busy = true; else open = want;
    paint(speed);
    if (busy) wake();
  };
  const paint = speed => {
    rects = layout(pos);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H + RIBBON);
    const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold');
    let lead = null, best = 0;
    /* Closed pages stand a little shorter and swell towards the open one, like a wave under the pointer */
    const shape = new Path2D(), box = []; let u = 0;
    pages.forEach((p, i) => {
      const { x, w, k } = rects[i], off = (u + p.m / 2 - pos) / (W < 700 ? 22 : 15); u += p.m;
      if (w < .05) return;
      const x0 = Math.round(x * dpr) / dpr, x1 = Math.round((x + w) * dpr) / dpr, full = Math.max(1 / dpr, x1 - x0);
      const ww = full > 4 ? full - Math.min(6, 1 + full * .04) : full;
      const lift = Math.max(Math.min(1, k * 1.15), Math.min(1, w / pageW * 1.2), .55 / (1 + off * off)), hh = H * (.7 + .3 * lift);
      box[i] = { x0, ww, y: (H - hh) / 2, hh };
      shape.roundRect(x0, (H - hh) / 2, ww, hh, full > 4 ? Math.min(14, ww / 2.6) : 0);
    });
    ctx.save(); ctx.clip(shape);
    pages.forEach((p, i) => {
      const { w, k } = rects[i]; if (!box[i]) return;
      const { x0, ww } = box[i];
      const cell = TINTS[p.d.n];
      if (cell && strip.complete && strip.naturalWidth) {
        const sw = Math.min(CELL[0], ww / H * CELL[1]);
        ctx.drawImage(strip, cell[2] * CELL[0] + (CELL[0] - sw) / 2, 0, sw, CELL[1], x0, 0, ww, H);
      } else { ctx.fillStyle = `oklch(.52 ${Math.min(.16, p.d.c * 1.2)} ${p.d.h})`; ctx.fillRect(x0, 0, ww, H); }
      const wide = w / pageW;                              /* with few pages left, every one is shown in full */
      if ((k > .012 || wide > .3) && speed < .05) {
        const im = (p === target && k > .9 && sharp(p)) || picture(p);
        if (im) {
          const iw = im.naturalWidth, ih = im.naturalHeight, sw = Math.min(iw, ww / H * ih);
          ctx.globalAlpha = Math.min(1, Math.max(0, (k - .02) / .2, (wide - .3) / .3));
          ctx.drawImage(im, (iw - sw) / 2, 0, sw, ih, x0, 0, ww, H); ctx.globalAlpha = 1;
        }
      }
      if (k >= best) { best = k; lead = i; }
    });
    ctx.restore();
    pages.forEach((p, i) => {
      if (!box[i]) return;
      const { x0, ww, y, hh } = box[i], foot = y + hh;
      if (saved.has(p.d.n) && p.m > .5) {                  /* bookmark ribbons hang out of the book */
        const rw = Math.max(5, Math.min(13, ww * .5)), rx = x0 + ww / 2 - rw / 2;
        ctx.fillStyle = gold; ctx.beginPath(); ctx.moveTo(rx, foot); ctx.lineTo(rx + rw, foot); ctx.lineTo(rx + rw, foot + 22); ctx.lineTo(rx + rw / 2, foot + 16); ctx.lineTo(rx, foot + 22); ctx.fill();
      }
    });
    if (lead != null) {
      const w = leaf.offsetWidth, x = Math.max(side, Math.min(W - w - side, rects[lead].x));
      leaf.style.transform = `translateX(${Math.round(x)}px)`;
      label(pages[lead].d);
    }
    leaf.style.visibility = lead == null ? 'hidden' : '';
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
    if (!target) return; const l = live();
    host.setAttribute('aria-valuemax', l.length || 1); host.setAttribute('aria-valuenow', l.indexOf(target) + 1);
    host.setAttribute('aria-valuetext', `${target.d.title}, ${target.d.name}`);
  };
  const aim = p => { if (p && p !== target) { target = p; say(); wake(); } };
  /* Which page would sit under x once the book has settled there */
  const under = x => {
    const l = live(); if (!l.length) return null;
    let lo = 0, hi = l.length; const o = open; open = 1;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2, r = layout(mid); let u = 0, at = 0;
      for (let j = 0; j < pages.length; j++) { const m = pages[j].m; if (u + m >= mid) { at = r[j].x + r[j].w * (m ? (mid - u) / m : 0); break; } u += m; }
      at < x ? lo = mid : hi = mid;
    }
    open = o;
    let u = 0; for (const p of pages) { u += p.m; if (p.to && u >= (lo + hi) / 2) return p; }
    return l[l.length - 1];
  };
  const size = () => {
    const r = host.getBoundingClientRect(); W = r.width; H = r.height - RIBBON; pageW = H * 2 / 3; dpr = Math.min(2, devicePixelRatio || 1);
    side = parseFloat(getComputedStyle(document.querySelector('.head')).paddingLeft);
    cv.width = Math.round(W * dpr); cv.height = Math.round(r.height * dpr); wake();
  };

  let held = null, heldMoved = false;
  const at = e => e.clientX - host.getBoundingClientRect().left;
  host.addEventListener('pointermove', e => {
    if (ride) return;
    if (e.pointerType === 'mouse') return aim(under(at(e)));
    if (!held) return;
    const dx = e.clientX - held.x; if (Math.abs(dx) > 7) held.drag = true;
    if (held.drag) {
      const n = live().length; pos = Math.max(.5, Math.min(n - .5, held.pos - dx / 15)); heldMoved = true;
      held.v = held.v * .6 + (e.clientX - held.px) / Math.max(1, e.timeStamp - held.pt) * .4; held.px = e.clientX; held.pt = e.timeStamp;
      let u = 0; for (const p of pages) { u += p.m; if (p.to && u >= pos) { if (target !== p) { target = p; say(); } break; } }
      wake();
    }
  });
  host.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || ride) return;
    held = { x: e.clientX, px: e.clientX, pt: e.timeStamp, pos, v: 0, drag: false }; heldMoved = false;
    try { host.setPointerCapture(e.pointerId); } catch (err) {}
  });
  let dragged = false;
  const letGo = () => {
    if (!held) return; dragged = held.drag;
    if (held.drag) { const l = live(), i = l.indexOf(target); aim(l[Math.max(0, Math.min(l.length - 1, i - Math.round(held.v * 16)))]); }
    held = null; wake();
  };
  host.addEventListener('pointerup', letGo); host.addEventListener('pointercancel', letGo);
  host.addEventListener('click', e => {
    if (dragged) { dragged = false; return; }
    if (ride) return;
    const x = at(e), i = rects.findIndex(r => r.w > 0 && x >= r.x && x < r.x + r.w), hit = e.detail === 0 ? target : pages[i];
    if (!hit) return;
    if (hit === target || rects[i].k > .5) return reader.open(hit.d, plate());
    aim(hit);
  });
  host.addEventListener('keydown', e => {
    const l = live(), i = l.indexOf(target); let j = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') j = i + 1; else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') j = i - 1;
    else if (e.key === 'PageUp') j = i + 10; else if (e.key === 'PageDown') j = i - 10;
    else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = l.length - 1;
    else if ((e.key === 'Enter' || e.key === ' ') && target) { e.preventDefault(); return reader.open(target.d, plate()); }
    if (j == null) return; e.preventDefault(); e.stopPropagation(); aim(l[Math.max(0, Math.min(l.length - 1, j))]);
  });
  leaf.addEventListener('click', e => { if (plainClick(e) && target) { e.preventDefault(); reader.open(labelled, plate()); } });

  /* A real picture laid over the open page, so it can travel into the reader */
  const plate = () => {
    const i = pages.indexOf(target), r = rects[i]; if (!r || r.w < pageW * .6) return null;
    const im = make('img'); im.src = thumb(target.d.n); im.alt = '';
    im.style.cssText = `position:absolute;top:0;left:${r.x}px;width:${r.w}px;height:${H}px;object-fit:cover;border-radius:14px;pointer-events:none`;
    host.append(im); im.temporary = true; return im;
  };

  return {
    start() {
      pages = [...book].sort(ORDER.colour).map(d => ({ d, m: 1, to: 1 }));
      strip.onload = wake; strip.src = 'assets/edge.webp';
      new ResizeObserver(size).observe(host); size();
      const i = Math.floor(pages.length * (.18 + Math.random() * .64)); target = pages[i]; pos = Math.max(0, i - 14); say();
    },
    sync() {
      const on = new Set(shown); let any = false;
      for (const p of pages) { p.to = on.has(p.d) ? 1 : 0; any = any || p.to; }
      if (!target || !target.to) {
        const i = pages.indexOf(target); let best = null, gap = 1e9;
        pages.forEach((p, j) => { if (p.to && Math.abs(j - i) < gap) { gap = Math.abs(j - i); best = p; } });
        target = best;
      }
      say(); wake();
    },
    resort() { pages.sort((a, b) => ORDER.colour(a.d, b.d)); wake(); },
    follow(d) { const p = pages.find(p => p.d === d); if (p && p.to) aim(p); },
    visible() { const r = host.getBoundingClientRect(); return r.bottom > 160 && r.top < innerHeight - 160; },
    riffle(d, done) {
      const p = pages.find(p => p.d === d); if (!p || !p.to || calm.matches) { aim(p); return done(null); }
      target = p; say(); const n = live().length, gap = Math.abs(centre(p) - pos);
      if (gap < n * .3) pos = centre(p) > n / 2 ? Math.min(pos, n * .08) : Math.max(pos, n * .92);
      ride = { from: pos, t0: performance.now(), ms: 700 + 5 * Math.abs(centre(p) - pos), done: () => done(plate()) }; wake();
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
    $('r-answer').value = answers[d.n] || ''; copyLabel(); markSaved(d);
    for (const [id, step, word] of [['r-prev', -1, 'Previous'], ['r-next', 1, 'Next']]) {
      const n = beside(step), b = $(id); b.disabled = !n; if (!n) continue;
      b.setAttribute('aria-label', `${word}: ${n.title}`); b.title = n.title;
      b.style.setProperty('--th', n.h); b.style.setProperty('--tc', n.c); b.firstElementChild.style.backgroundImage = `url(${thumb(n.n)})`;
      new Image().src = pic(n.n);
    }
    document.title = `${d.title} | Bot scenario book`;
    box.querySelector('.page').scrollTop = 0; box.querySelector('.spread').scrollTop = 0;
  };
  const copyLabel = () => { $('r-copy').textContent = answers[current.n] ? 'Copy scenario and answer' : 'Copy scenario'; };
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
  const onScreen = el => { const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; };

  const open = (d, src, push = true) => {
    if (box.open) return turnTo(d, 0);
    from = document.activeElement;
    if (push) { try { history.pushState({ reader: 1 }, '', '#s' + d.n); pushed = true; } catch (e) { pushed = false; } }
    travel(src, () => $('r-img').parentNode, () => { fill(d); box.showModal(); box.querySelector('.spread').scrollTop = 0; });
  };
  const hide = () => {
    if (!box.open || !current) return;
    const d = current, dst = () => !d.el.hidden && onScreen(d.img) ? d.img.parentNode : null;
    current = null; document.title = 'Bot scenario book'; edge.follow(d);
    if (!d.el.hidden && !edge.visible() && !onScreen(d.el)) d.el.scrollIntoView({ block: 'center', behavior: 'instant' });
    travel($('r-img').parentNode, dst, () => {
      box.close();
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
  $('r-answer').oninput = e => {
    const v = e.target.value; if (v.trim()) answers[current.n] = v; else delete answers[current.n];
    store.set('answers', answers); copyLabel(); facets.forEach(u => u());
  };
  box.addEventListener('cancel', e => { e.preventDefault(); close(); });

  let sx = 0, sy = 0, swiping = false;
  box.addEventListener('touchstart', e => { swiping = e.touches.length === 1 && !e.target.closest('textarea'); sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (swiping && !String(getSelection()) && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) turn(dx < 0 ? 1 : -1);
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
