import { sectionTop } from './utils.js';

/* ─── MOBILE DRAWER TOGGLE ─── */
const hamburger = document.getElementById('hamburger');
const drawer = document.getElementById('mobile-drawer');
const drawerScrim = document.getElementById('mobile-drawer-scrim');
const drawerClose = document.getElementById('drawer-close');

function setDrawerOpen(open) {
  drawer.classList.toggle('open', open);
  drawerScrim.classList.toggle('open', open);
  hamburger.classList.toggle('open', open);
  hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
  hamburger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  document.body.style.overflow = open ? 'hidden' : '';
  if (open) drawerClose.focus();
}

hamburger.addEventListener('click', () => {
  setDrawerOpen(!drawer.classList.contains('open'));
});
// closing without choosing a link hands focus back to the button that opened it
function dismissDrawer() {
  setDrawerOpen(false);
  hamburger.focus();
}
drawerClose.addEventListener('click', dismissDrawer);
drawerScrim.addEventListener('click', dismissDrawer);
document.addEventListener('keydown', e => {
  if (!drawer.classList.contains('open')) return;
  if (e.key === 'Escape') { dismissDrawer(); return; }
  if (e.key !== 'Tab') return;
  // it is a modal: Tab cycles inside it
  const stops = [...drawer.querySelectorAll('a, button')];
  const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
  if (document.activeElement !== edge) return;
  e.preventDefault();
  (e.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
});
// Close drawer when a nav link inside it is clicked
drawer.querySelectorAll('.drawer-nav a').forEach(a => {
  a.addEventListener('click', () => setDrawerOpen(false));
});

/* ─── NAV SCROLL STATE ─── */
window.addEventListener('scroll', () => {
  document.querySelector('nav').classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

/* ─── SCROLL-SPY ─── */
const SPY_SECTIONS = ['projects', 'skills', 'background', 'off-clock'];
const spyMap = {};
SPY_SECTIONS.forEach(id => {
  const el = document.getElementById(id);
  const link = document.querySelector(`.nav-links a[href="#${id}"]`);
  if (el && link) spyMap[id] = { el, link };
});

function updateScrollSpy() {
  const threshold = window.scrollY + window.innerHeight * 0.55;
  let active = null;
  for (const id of SPY_SECTIONS) {
    const entry = spyMap[id];
    if (!entry) continue;
    if (sectionTop(id) <= threshold) active = id;
  }
  Object.entries(spyMap).forEach(([id, { link }]) => {
    link.classList.toggle('active', id === active);
  });
}

window.addEventListener('scroll', updateScrollSpy, { passive: true });
updateScrollSpy();

/* ─── DYNAMIC YEAR ─── */
const yearEl = document.getElementById('footer-year');
if (yearEl) yearEl.textContent = new Date().getFullYear();
