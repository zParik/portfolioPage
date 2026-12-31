/* ─── FLIGHT ─── */
/* Scroll drives a camera forward through one space. The page's own elements are
   moved into that space, not copied, so dossiers, radar, terminal and tab order
   keep working. Below the size limits, with reduced motion, or in flat view,
   the elements go back to where they came from and the page is a normal page. */
import { setSectionLookup } from './utils.js';
import { startRadar, pauseRadar, easeRadar } from './radar.js';
import { createSpace } from './flight-space.js';

const PERSPECTIVE = 1000;
const FOG_FULL = 760;     // fully visible up to this distance ahead
const FOG_END = 2300;     // gone by this distance
const PASS_START = -240;  // begins to fade once it is this far behind the plane
const PASS_END = -700;

const DEG = 180 / Math.PI;

const root = document.documentElement;
const toggle = document.getElementById('view-toggle');
const capable = window.matchMedia('(min-width: 1024px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)');

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = t => t * t * (3 - 2 * t);
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

let flight = null;

function readPref() { try { return localStorage.getItem('view'); } catch { return null; } }
function writePref(v) { try { localStorage.setItem('view', v); } catch { /* private mode: the choice lasts for this page */ } }
let pref = readPref();

function build() {
  const main = $('main');
  const hero = $('.hero');
  const track = document.createElement('div');
  track.className = 'fl-track';
  track.innerHTML = '<div class="fl-stage"><canvas class="fl-space" aria-hidden="true"></canvas><div class="fl-world"></div></div>';
  main.prepend(track);
  const stage = track.firstElementChild;
  const world = stage.querySelector('.fl-world');
  const space = createSpace(stage.querySelector('.fl-space'));

  /* ── Lift elements out of the page, remembering the way back ── */
  const homes = [];
  const items = [];
  function lift(el, cls) {
    const mark = document.createComment('flight');
    el.replaceWith(mark);
    homes.push({ el, mark, cls });
    return add(el, cls);
  }
  function add(el, cls) {
    el.classList.add('fl-item');
    if (cls) el.classList.add(cls);
    world.appendChild(el);
    const item = { el, x: 0, y: 0, d: 0, turn: 0, fogEnd: FOG_END, passEnd: PASS_END };
    items.push(item);
    return item;
  }

  root.classList.add('flight');
  const heading = id => lift($(`#${id} .section-header`), 'fl-heading');

  const heroItem = lift(hero, 'fl-hero');
  const work = heading('projects');
  work.el.classList.add('fl-heading-work');
  const ring = lift($('.radar-wrap'), 'fl-ring');
  const guideEl = document.createElement('div');
  const legendHome = { el: $('.radar-legend'), mark: document.createComment('flight') };
  const instrHome = { el: $('#radar-instruction'), mark: document.createComment('flight') };
  for (const h of [legendHome, instrHome]) { h.el.replaceWith(h.mark); homes.push(h); guideEl.appendChild(h.el); }
  const guide = add(guideEl, 'fl-guide');

  const files = $$('#manifest-list .casefile, #earlier-work-list .casefile').map(el => lift(el));
  const leads = files.filter(f => f.el.classList.contains('casefile--lead'));
  const rest = files.filter(f => !f.el.classList.contains('casefile--lead'));

  const skills = heading('skills');
  const cells = $$('#skills .spec-cell').map(el => lift(el));
  const people = lift($('.humint-block'));

  const background = heading('background');
  const gate = lift($('.edu-abbr'), 'fl-gate');
  const edu = lift($('.edu-row'));
  const certs = lift($('.certs-list').parentElement, 'fl-certs');

  const off = heading('off-clock');
  const stamp = lift($('.offclock-bg-stamp'));
  const hobbies = $$('.offclock-item').map(el => lift(el));
  const term = lift($('.offclock-terminal'));

  const loopEl = document.createElement('div');
  loopEl.setAttribute('aria-hidden', 'true');
  loopEl.innerHTML = '<img src="ouroboros.webp" width="1100" height="1100" alt="">';
  const loop = add(loopEl, 'fl-return-ring');
  const contact = lift($('.contact-block'), 'fl-contact');

  const radar = $('#intel-radar');
  const words = [...hero.querySelectorAll('.hero-name-word')];
  const voxel = hero.querySelector('.hero-voxel-bg');
  // how far each hero line pulls away from the page plane as the camera moves in
  const heroLayers = [['.hero-role', 0.42], ['.hero-impact', 0.3], ['.hero-abstract', 0.18], ['.hero-bottom-row', 0.08], ['.hero-manifest', 0]]
    .map(([s, k]) => ({ el: hero.querySelector(s), k }));

  const scene = { volume: null, wires: [] };
  let keys = [], stops = {}, W = 0, H = 0;

  /* ── Lay out the route ── */
  /* Positions are given as they look from the stop: ax, ay are fractions of the
     viewport, rel is distance beyond the stop. */
  function place(item, stop, ax, ay, rel = 0) {
    const s = PERSPECTIVE / (PERSPECTIVE + rel);
    item.x = stop.x + (ax * W) / s;
    item.y = stop.y + (ay * H) / s;
    item.d = stop.d + rel;
  }

  /* Share a left edge with another item, as headings do with what they head */
  function alignLeft(item, other) {
    item.d = other.d;
    item.x = other.x + (item.el.offsetWidth - other.el.offsetWidth) / 2;
  }

  function layout() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    const ringSize = Math.round(Math.min(H * 0.8, W * 0.52, 820));
    stage.style.setProperty('--ring', ringSize + 'px');
    radar.dataset.maxSize = ringSize;
    space.resize();

    keys = [];
    stops = {};
    let u = 0;
    // a key is a place the camera rests; `travel` is the scroll it takes to get there
    const key = (d, x, y, travel, glide = 0.25) => { u += travel; keys.push({ u, d, x, y, glide }); return { d, x, y, u }; };
    const hold = amount => { const k = keys[keys.length - 1]; u += amount; keys.push({ ...k, u }); };

    // Hero. On short windows the camera tilts down the page before it moves in.
    const over = Math.max(0, hero.offsetHeight - H);
    heroItem.d = 0;
    key(0, 0, -over / 2, 0);
    if (over) key(0, 0, over / 2, over / H, 1);
    hold(0.12);
    const gap = { x: (words[0].offsetLeft + words[0].offsetWidth + words[1].offsetLeft) / 2, y: words[0].offsetHeight / 2 };
    const name = hero.querySelector('.hero-name');
    const inner = hero.querySelector('.hero-inner');
    gap.x += inner.offsetLeft + name.offsetLeft - hero.offsetWidth / 2;
    gap.y += inner.offsetTop + name.offsetTop - hero.offsetHeight / 2;
    key(620, gap.x, gap.y, 0.75, 0.9);

    // Radar inside the ring
    const work0 = key(3000, 0, 0, 1.25);
    stops.projects = work0.u;
    place(ring, work0, 0.19, 0);
    place(work, work0, -0.26, -0.13, 40);
    place(guide, work0, -0.26, 0.12, 0);
    alignLeft(work, guide);
    ring.fogEnd = 3300;
    ring.passEnd = -800;
    hold(0.35);

    // Through the ring, then the files, in a tunnel that is never drawn:
    // everything in it keeps within `bore` of the flight path, so nothing
    // has left the screen by the time the camera is level with it.
    const bore = Math.min(W * 0.36, H * 0.62);
    const mouth = keys.length;
    let d = work0.d + 1000;
    key(d, ring.x, ring.y, 0.8, 0.9);
    d += 900;
    const small = [];
    leads.forEach((file, i) => {
      const side = i % 2 ? -1 : 1;
      const stop = key(d, side * 60, i % 3 === 1 ? -30 : 20, i ? 1 : 0.7, 0.42);
      if (!i) stops.files = stop.u;
      place(file, stop, side * Math.min(0.2, (bore * 0.52) / W), 0.01);
      file.turn = 1;
      file.fogEnd = 1650;   // the next lead stays a hint until this one has passed
      if (!i) {
        // the first file is PaleGuard: its byte volume assembles alongside
        scene.volume = { x: stop.x - bore * 0.7, y: stop.y, d: stop.d + 150 };
        hold(0.2);
      }
      // two smaller files in the gap before the next lead, on opposite walls
      const pair = rest.slice(i * 2, i * 2 + 2);
      pair.forEach((item, n) => {
        const rel = n ? 1120 : (i ? 580 : 700);
        small.push({ item, d: d + rel, sx: n ? side : -side, sy: (i + n) % 2 ? 1 : -1 });
      });
      d += pair.length ? 1700 : 1450;
    });

    // the flight path between two stops is a straight line, so this is exact
    const path = keys.slice(mouth - 1);
    const axis = at => {
      let n = 1;
      while (n < path.length - 1 && path[n].d < at) n++;
      const a = path[n - 1], b = path[n], t = b.d > a.d ? clamp((at - a.d) / (b.d - a.d), 0, 1) : 1;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    };
    for (const { item, d: at, sx, sy } of small) {
      const c = axis(at);
      Object.assign(item, { d: at, x: c.x + sx * bore * 0.46, y: c.y + sy * bore * 0.27, turn: 1, early: 320 });
    }

    // Capabilities: primary skills nearest, applied furthest
    d += 300;
    const near = key(d, 0, 0, 0.95);
    stops.skills = near.u;
    place(skills, near, 0, -0.3, 0);
    place(cells[0], near, -0.2, 0.04);
    place(cells[1], near, 0.2, 0.12);
    hold(0.12);
    const mid = key(d + 1000, 0, 0, 0.7, 0.42);
    place(cells[2], mid, 0.21, -0.1);
    place(cells[3], mid, -0.21, 0.08);
    const far = key(d + 2000, 0, 0, 0.7, 0.42);
    place(cells[4], far, -0.2, -0.12);
    place(cells[5], far, 0.2, 0.06);
    const hub = { x: skills.x, y: skills.y + 50, d: skills.d };
    scene.wires = cells.map((c, i) => ({
      a: i < 2 ? hub : cells[i < 4 ? 3 - i : i - 4], b: c, bow: i % 2 ? 90 : -90, phase: i / 6,
      domain: c.el.dataset.domain,
    }));
    d += 3100;
    const ppl = key(d, 0, 0, 0.75);
    place(people, ppl, 0, 0);
    hold(0.1);

    // Background: through the letters
    d += 1300;
    gate.x = 0; gate.y = 0; gate.d = d;
    gate.passEnd = -760;
    d += 1300;
    const bg = key(d, 0, 0, 1.15);
    stops.background = bg.u;
    place(background, bg, -0.21, -0.25, 60);
    place(edu, bg, -0.21, 0.02);
    alignLeft(background, edu);
    place(certs, bg, 0.22, 0.02, 90);
    hold(0.25);

    // Off-clock: the stamp comes down from behind the camera
    d += 2300;
    const oc = key(d, 0, 0, 1.1);
    stops['off-clock'] = oc.u;
    place(off, oc, -0.26, -0.33, 30);
    place(stamp, oc, 0.17, -0.25, 0);
    place(hobbies[0], oc, -0.31, -0.1, 0);
    alignLeft(off, hobbies[0]);
    place(hobbies[1], oc, -0.09, -0.04, 130);
    place(hobbies[2], oc, -0.27, 0.19, 110);
    place(hobbies[3], oc, -0.07, 0.25, 0);
    place(term, oc, 0.25, 0.14, 40);
    hold(0.3);

    // The ring again, with the way out inside it
    d += 2500;
    const end = key(d, 0, 0, 1.15);
    stops.contact = end.u;
    place(loop, end, 0, 0, 0);
    place(contact, end, 0, 0.02, -20);
    loop.fogEnd = 3300;

    track.style.height = `${(u + 1) * H}px`;
  }

  /* ── Scroll position → camera ── */
  function cameraAt(u) {
    let i = 1;
    while (i < keys.length - 1 && keys[i].u < u) i++;
    const a = keys[i - 1], b = keys[i];
    const t = b.u > a.u ? clamp((u - a.u) / (b.u - a.u), 0, 1) : 1;
    // glide mixes some linear travel in, so scrolling never feels stuck at a stop
    const e = smooth(t) * (1 - b.glide) + t * b.glide;
    return { d: a.d + (b.d - a.d) * e, x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e };
  }

  /* The scroll position that puts the camera at a depth */
  function scrollFor(d) {
    let lo = 0, hi = keys[keys.length - 1].u;
    for (let n = 0; n < 24; n++) { const mid = (lo + hi) / 2; if (cameraAt(mid).d < d) lo = mid; else hi = mid; }
    return hi;
  }

  /* ── Placing things ── */
  function opacityFor(item, rel) {
    if (rel > 0) return 1 - smooth(clamp((rel - FOG_FULL) / (item.fogEnd - FOG_FULL), 0, 1));
    return 1 - smooth(clamp((PASS_START - rel) / (PASS_START - item.passEnd), 0, 1));
  }

  function cull(item, on) {
    if (item.culled === on) return;
    item.culled = on;
    item.el.toggleAttribute('data-culled', on);
    if (on) { item.el.style.opacity = ''; item.el.style.transform = 'translate(-50%, -50%)'; }
  }

  function placeItem(item, cam) {
    let rel = item.d - cam.d;
    if (item === stamp) {
      // falls from behind the lens onto its plane as the camera closes in
      const t = clamp((880 - rel) / 420, 0, 1);
      const o = t <= 0 ? 0 : 1;
      cull(item, !o || rel < PASS_END);
      if (item.culled) return;
      rel = -640 + (rel + 640) * (1 - Math.pow(1 - t, 3));
      item.el.style.opacity = Math.min(t * 1.4, opacityFor(item, item.d - cam.d)).toFixed(3);
      item.el.style.transform = `translate3d(${(item.x - cam.x).toFixed(2)}px, ${(item.y - cam.y).toFixed(2)}px, ${(-rel).toFixed(2)}px) translate(-50%, -50%) rotate(-7deg)`;
      return;
    }
    const o = item === heroItem ? (rel > -1100 ? 1 : 0) : opacityFor(item, rel);
    cull(item, o < 0.01);
    if (item.culled) return;
    // files turn to face the lens wherever they are, a little further in while distant
    let turn = '';
    if (item.turn) {
      const dx = item.x - cam.x, dy = item.y - cam.y, reach = PERSPECTIVE + rel;
      const yaw = Math.atan2(dx, reach) * DEG + 9 * clamp(rel / 900, 0, 1) * dx / (Math.abs(dx) + 80);
      turn = ` rotateY(${(-yaw).toFixed(2)}deg) rotateX(${(Math.atan2(dy, Math.hypot(dx, reach)) * DEG).toFixed(2)}deg)`;
    }
    item.el.toggleAttribute('data-far', o < 0.45);
    if (item !== heroItem) item.el.style.opacity = o.toFixed(3);
    item.el.style.transform =
      `translate3d(${(item.x - cam.x).toFixed(2)}px, ${(item.y - cam.y).toFixed(2)}px, ${(-rel).toFixed(2)}px) translate(-50%, -50%)` +
      turn;
    if (item === heroItem) placeHero(-rel);
    if (item === ring) {
      // the screen switches off as the camera reaches it, leaving the ring to fly through
      const lit = clamp(1 + (rel + 60) / 300, 0, 1);
      radar.style.filter = lit < 1 ? `opacity(${lit.toFixed(3)})` : '';
      const bootText = item.el.querySelector('.crt-boot-text');
      if (bootText) bootText.style.opacity = lit < 1 ? lit.toFixed(3) : '';
    }
  }

  function placeHero(z) {
    if (z < 0.5) {
      for (const el of [...words, voxel, ...heroLayers.map(l => l.el)]) { el.style.transform = ''; el.style.opacity = ''; }
      return;
    }
    const near = (extra) => clamp(1 - (z + extra - 260) / 420, 0, 1).toFixed(3);
    // the two names part and the camera goes between them
    const push = z * 0.32, open = z * 0.62;
    words[0].style.transform = `translate3d(${-open}px, ${-z * 0.05}px, ${push}px) rotateY(${z * 0.03}deg)`;
    words[1].style.transform = `translate3d(${open}px, ${z * 0.05}px, ${push}px) rotateY(${-z * 0.03}deg)`;
    words[0].style.opacity = words[1].style.opacity = clamp(1 - (z + push - 520) / 330, 0, 1).toFixed(3);
    for (const { el, k } of heroLayers) {
      el.style.transform = `translate3d(0, ${(z * 0.3).toFixed(1)}px, ${(z * k).toFixed(1)}px)`;
      el.style.opacity = near(z * k);
    }
    voxel.style.transform = `translateY(-50%) translateZ(${(-z * 0.45).toFixed(1)}px)`;
    voxel.style.opacity = clamp(1 - (z - 500) / 500, 0, 1).toFixed(3);
  }

  /* ── Loop ── */
  const cam = { d: 0, x: 0, y: 0, v: 0 };
  const eye = { x: 0, y: 0, d: 0, v: 0 };
  let px = 0, py = 0, tx = 0, ty = 0, last = 0, raf = 0, still = 0, radarOn = false, drawn = null;

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05) || 0.016;
    last = now;
    if (document.body.classList.contains('file-open')) return;   // a folder is open in front: hold still
    const target = cameraAt(window.scrollY / H);
    // the browser already eases the wheel; this only takes the edge off, so the camera stays under the hand
    const k = 1 - Math.exp(-dt * 28);
    const before = cam.d;
    cam.d += (target.d - cam.d) * k;
    cam.x += (target.x - cam.x) * k;
    cam.y += (target.y - cam.y) * k;
    if (Math.abs(target.d - cam.d) < 0.6) { cam.d = target.d; cam.x = target.x; cam.y = target.y; }
    cam.v += ((cam.d - before) / dt - cam.v) * Math.min(1, dt * 14);
    px += (tx - px) * Math.min(1, dt * 5);
    py += (ty - py) * Math.min(1, dt * 5);

    // the pointer leans the camera, so near things shift more than far things
    eye.d = cam.d; eye.v = cam.v;
    eye.x = cam.x + px * 54;
    eye.y = cam.y + py * 30;

    const sig = `${eye.d.toFixed(1)}|${eye.x.toFixed(1)}|${eye.y.toFixed(1)}`;
    if (sig !== drawn) {
      drawn = sig;
      still = now;
      world.classList.add('moving');
      easeRadar(true);
      world.style.transform = `rotateZ(${clamp((target.x - cam.x) * 0.012, -2.5, 2.5).toFixed(3)}deg)`;
      for (const item of items) placeItem(item, eye);
      const rel = ring.d - eye.d;
      const on = rel < 1500 && rel > -420;
      if (on !== radarOn) { radarOn = on; if (on) startRadar(); else pauseRadar(); }
    } else if (still && now - still > 700) {
      still = 0;
      easeRadar(false);
      world.classList.remove('moving');   // let the browser redraw text at rest
    }
    space.draw(eye, scene, now);
  }

  /* ── Going somewhere on purpose ── */
  let trip = 0;
  function cancelTrip() { cancelAnimationFrame(trip); trip = 0; }
  function flyTo(u) {
    cancelTrip();
    const from = window.scrollY, to = u * H, start = performance.now();
    const ms = clamp(700 + Math.abs(to - from) / H * 150, 700, 2300);
    const step = now => {
      const t = clamp((now - start) / ms, 0, 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      window.scrollTo(0, from + (to - from) * e);
      trip = t < 1 ? requestAnimationFrame(step) : 0;
    };
    trip = requestAnimationFrame(step);
  }

  function onClick(e) {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const id = a.getAttribute('href').slice(1);
    if (id && !(id in stops)) return;
    e.preventDefault();
    history.pushState(null, '', id ? '#' + id : location.pathname + location.search);
    flyTo(id ? stops[id] : 0);
  }

  // Tabbing to something still out in the dark flies to it.
  // Focus handed back by a closing dossier does not: the visitor never left.
  let tabbing = false;
  function onFocus(e) {
    if (!tabbing) return;
    const el = e.target.closest('.fl-item');
    if (!el || !e.target.matches(':focus-visible')) return;
    const item = items.find(i => i.el === el);
    const target = item === heroItem ? 0 : item.d - (item.early || 0);
    if (Math.abs(target - cam.d) < 200) return;
    if (item.early) { flyTo(scrollFor(target)); return; }   // between two stops: hold just short of it
    let best = keys[0];
    for (const k of keys) if (Math.abs(k.d - target) < Math.abs(best.d - target)) best = k;
    flyTo(best.u);
  }

  const onPointer = e => { tx = e.clientX / W - 0.5; ty = e.clientY / H - 0.5; };
  const onScrollKey = e => { tabbing = e.key === 'Tab'; if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key)) cancelTrip(); };
  // focus() on something mid-air must never scroll the stage itself
  const onStageScroll = () => { stage.scrollTop = 0; stage.scrollLeft = 0; };

  function relayout() {
    const at = H ? window.scrollY / H : 0;
    layout();
    window.scrollTo(0, at * H);
    drawn = null;
  }
  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (flight) relayout(); }, 120); };

  // decode both rings now, not in the frame where they first appear
  for (const img of world.querySelectorAll('img')) { img.loading = 'eager'; img.decode().catch(() => {}); }

  layout();
  setSectionLookup(id => (id in stops ? stops[id] * H : Infinity));
  Object.assign(cam, cameraAt(window.scrollY / H));
  document.fonts?.ready.then(() => { if (flight) relayout(); });
  document.addEventListener('click', onClick);
  world.addEventListener('focusin', onFocus);
  stage.addEventListener('scroll', onStageScroll);
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.addEventListener('wheel', cancelTrip, { passive: true });
  window.addEventListener('touchstart', cancelTrip, { passive: true });
  window.addEventListener('keydown', onScrollKey, true);
  raf = requestAnimationFrame(tick);

  return {
    flyTo,
    stops,
    get stopMap() { return stops; },
    /* Which section the visitor is in, so switching views keeps their place */
    section() {
      const u = window.scrollY / H + 0.3;
      return Object.entries(stops).filter(([id, at]) => id !== 'files' && at <= u).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    },
    jump(id) { window.scrollTo(0, (stops[id] || 0) * H); Object.assign(cam, cameraAt(window.scrollY / H)); drawn = null; },
    destroy() {
      cancelAnimationFrame(raf);
      cancelTrip();
      clearTimeout(resizeTimer);
      document.removeEventListener('click', onClick);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('wheel', cancelTrip);
      window.removeEventListener('touchstart', cancelTrip);
      window.removeEventListener('keydown', onScrollKey, true);
      pauseRadar();
      setSectionLookup(null);
      delete radar.dataset.maxSize;
      radar.style.filter = '';
      placeHero(0);
      for (const { el, mark, cls } of homes) {
        el.classList.remove('fl-item', 'fl-heading-work', ...(cls ? [cls] : []));
        el.removeAttribute('data-culled');
        el.removeAttribute('data-far');
        el.style.transform = '';
        el.style.opacity = '';
        if (el.classList.contains('reveal')) el.classList.add('visible');
        mark.replaceWith(el);
      }
      track.remove();
      root.classList.remove('flight');
    },
  };
}

/* ─── CHOOSING THE VIEW ─── */
function apply() {
  const want = capable.matches && pref !== 'flat';
  root.classList.toggle('flat-view', !want && pref === 'flat');
  toggle.hidden = !capable.matches;
  toggle.textContent = pref === 'flat' ? 'Fly view' : 'Flat view';
  if (want && !flight) {
    // the radar may have been opened in the flat page; the flight owns it now
    $('#radar-section').hidden = true;
    $('#manifest-section').hidden = false;
    flight = build();
  } else if (!want && flight) {
    flight.destroy();
    flight = null;
  }
}

toggle.addEventListener('click', () => {
  let here = null;
  if (flight) here = flight.section();
  else {
    for (const id of ['projects', 'skills', 'background', 'off-clock', 'contact']) {
      if (document.getElementById(id).getBoundingClientRect().top < window.innerHeight * 0.5) here = id;
    }
  }
  pref = pref === 'flat' ? 'fly' : 'flat';
  writePref(pref);
  apply();
  if (flight) flight.jump(here);
  else if (here) document.getElementById(here).scrollIntoView({ behavior: 'instant' });
  else window.scrollTo({ top: 0, behavior: 'instant' });
});
capable.addEventListener('change', apply);

apply();
if (flight && location.hash.slice(1) in flight.stopMap) flight.jump(location.hash.slice(1));
