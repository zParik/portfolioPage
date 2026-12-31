/* ─── DOSSIER SYSTEM ─── */
import { prefersReducedMotion, escHtml, applyRedaction } from './utils.js';
import { observeCountUps } from './count-up.js';
import { openFolder } from './folder.js';

const overlay = document.getElementById('dossier-overlay');
const panel = document.getElementById('dossier-panel');
const closeBtn = document.getElementById('dossier-close');

const fields = {
  stamp: document.getElementById('dossier-stamp'),
  fileNo: document.getElementById('dossier-file-no'),
  badge: document.getElementById('dossier-badge'),
  name: document.getElementById('dossier-name'),
  role: document.getElementById('dossier-role'),
  statusText: document.getElementById('dossier-status-text'),
  overview: document.getElementById('dossier-overview'),
  architecture: document.getElementById('dossier-architecture'),
  contribution: document.getElementById('dossier-contribution'),
  outcome: document.getElementById('dossier-outcome'),
  links: document.getElementById('dossier-links'),
  video: document.getElementById('dossier-video'),
  fileId: document.getElementById('dossier-file-id'),
};

let isOpen = false;
let currentCard = null;


function setDossierField(el, text) {
  const parts = text.split('||').map(s => s.trim()).filter(Boolean);
  if (parts.length <= 1) { el.innerHTML = applyRedaction(escHtml(text)); return; }
  el.innerHTML = parts.map((p, i) => {
    const colonIdx = p.indexOf(':');
    if (i === 0 && colonIdx > 0 && colonIdx < 20) {
      const label = escHtml(p.slice(0, colonIdx + 1));
      const rest = applyRedaction(escHtml(p.slice(colonIdx + 1).trim()));
      return `<span class="df-label">${label}</span> ${rest}`;
    }
    return `<span class="df-bullet">${applyRedaction(escHtml(p))}</span>`;
  }).join('');
}

function populateDossier(card) {
  const d = card.dataset;

  const clearance = (d.dossierClearance || '').toUpperCase();
  const ink = clearance.includes('SEALED') ? 'sealed' : clearance.includes('ACTIVE') ? 'active' : 'declassified';

  fields.stamp.textContent = clearance;
  fields.stamp.className = 'dossier-stamp clearance-' + ink;

  const status = (d.dossierStatus || '').toUpperCase();
  fields.fileNo.textContent = card.querySelector('.manifest-filenum')?.textContent || '';
  fields.badge.textContent = (d.dossierBadge || '').split('|').pop().trim();   // the part before the bar repeats the status
  fields.name.textContent = d.dossierName || '';
  fields.role.textContent = d.dossierRole || '';
  fields.statusText.textContent = status.charAt(0) + status.slice(1).toLowerCase();
  setDossierField(fields.overview, d.dossierOverview || '');
  setDossierField(fields.architecture, d.dossierArchitecture || '');
  setDossierField(fields.contribution, d.dossierContribution || '');
  setDossierField(fields.outcome, d.dossierOutcome || '');

  // Populate metrics strip
  const metricsStrip = document.getElementById('dossier-metrics-strip');
  if (metricsStrip) {
    if (d.dossierStat) {
      let html = `<div class="dossier-metric">
        <div class="dossier-metric-val"${d.dossierStatCount ? ` data-count-target="${d.dossierStatCount}" data-count-suffix="${d.dossierStatSuffix || ''}"` : ''}>${d.dossierStat}</div>
        <div class="dossier-metric-label">${d.dossierStatLabel || ''}</div>
      </div>`;
      if (d.dossierStat2) {
        html += `<div class="dossier-metric">
          <div class="dossier-metric-val">${d.dossierStat2}</div>
          <div class="dossier-metric-label">${d.dossierStat2Label || ''}</div>
        </div>`;
      }
      metricsStrip.innerHTML = html;
      metricsStrip.style.display = '';
      // Re-observe any count-up elements in the metrics strip
      observeCountUps(metricsStrip);
    } else {
      metricsStrip.style.display = 'none';
    }
  }

  const unredacted = d.dossierUnredacted === 'true';
  [fields.overview, fields.architecture, fields.contribution, fields.outcome].forEach(el => {
    el.classList.toggle('redacted', !unredacted);
  });

  // Video: nothing is fetched but the poster until it is played
  fields.video.replaceChildren();
  fields.video.hidden = !d.dossierVideo;
  if (d.dossierVideo) {
    const v = document.createElement('video');
    Object.assign(v, { src: d.dossierVideo, poster: d.dossierPoster || '', controls: true, preload: 'none', playsInline: true });
    v.width = 1280; v.height = 720;
    v.setAttribute('aria-label', d.dossierVideoLabel);
    const cap = document.createElement('figcaption');
    cap.textContent = d.dossierVideoLabel;
    fields.video.append(v, cap);
  }

  // Links
  fields.links.innerHTML = '';
  if (d.dossierGithub) {
    const a = document.createElement('a');
    a.className = 'dossier-link';
    a.href = d.dossierGithub;
    a.target = '_blank';
    a.rel = 'noopener';
    a.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>View source`;
    fields.links.appendChild(a);
  }
  if (d.dossierLink) {
    const a = document.createElement('a');
    a.className = 'dossier-link';
    a.href = d.dossierLink;
    a.target = '_blank';
    a.rel = 'noopener';
    a.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/></svg>${escHtml(d.dossierLinkLabel || 'Live demo')}`;
    fields.links.appendChild(a);
  }
  if (d.dossierPaper) {
    const a = document.createElement('a');
    a.className = 'dossier-link';
    a.href = d.dossierPaper;
    a.target = '_blank';
    a.rel = 'noopener';
    a.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/></svg>Read paper`;
    fields.links.appendChild(a);
  }
  if (d.dossierDemo) {
    const urls = d.dossierDemo.split(',').map(u => u.trim()).filter(Boolean);
    urls.forEach((url, i) => {
      const a = document.createElement('a');
      a.className = 'dossier-link';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>Demo ${urls.length > 1 ? i + 1 : ''}`.trim();
      fields.links.appendChild(a);
    });
  }

  const nameSlug = (d.dossierName || 'UNKNOWN').replace(/[^A-Z0-9]/gi, '-').toUpperCase();
  fields.fileId.textContent = 'FILE-' + nameSlug + '-' + new Date().getFullYear();
}

const inner = panel.querySelector('.dossier-inner');
let folder = null;          // the open case file on the desk, while there is one

/* Divider tabs: jump to a section, and follow the reading position */
const tabs = [...panel.querySelectorAll('.dossier-tab')];
const sections = tabs.map(t => document.getElementById('dossier-sec-' + t.dataset.section));
let picked = -1;            // a clicked tab stays lit until the reader scrolls by hand
function markTab() {
  const line = inner.scrollTop + inner.clientHeight * 0.35;
  const end = inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 4;
  let at = 0;
  sections.forEach((s, i) => { if (s.offsetTop <= line) at = i; });
  if (end && inner.scrollTop > 0) at = sections.length - 1;
  if (picked >= 0) at = picked;
  tabs.forEach((t, i) => t.setAttribute('aria-current', String(i === at)));
}
inner.addEventListener('scroll', markTab, { passive: true });
['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach(e =>
  inner.addEventListener(e, () => { picked = -1; }, { passive: true }));
tabs.forEach((t, i) => t.addEventListener('click', () => {
  picked = i;
  markTab();
  inner.scrollTo({ top: sections[i].offsetTop - 20, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
}));

function showPanel() {
  picked = -1;
  markTab();
  panel.classList.remove('dossier-scanning');
  panel.classList.add('dossier-revealed');
  closeBtn.focus();
}

function openDossier(card) {
  if (isOpen) return;
  folder?.dispose();        // still putting the last one away
  isOpen = true;
  currentCard = card;
  history.pushState({ dossierOpen: true }, '');

  populateDossier(card);
  inner.scrollTop = 0;
  panel.classList.remove('dossier-revealed');
  panel.classList.add('dossier-scanning');
  overlay.classList.remove('from-folder', 'filing');
  overlay.style.display = 'flex';
  document.body.style.overflow = 'hidden';
  document.body.classList.add('file-open');
  card.classList.add('dossier-card-open');

  if (prefersReducedMotion) {
    overlay.classList.add('active');
    showPanel();
    return;
  }

  overlay.classList.add('from-folder', 'filing');
  overlay.offsetHeight;     // the scrim fades in from here
  overlay.classList.add('active');
  const mine = folder = openFolder(card, overlay, panel);
  mine.opened.then(ok => {
    if (!ok || !isOpen || folder !== mine) return;
    overlay.classList.remove('filing');
    showPanel();
  });
}

function putAway(card) {
  folder?.dispose();
  folder = null;
  overlay.classList.remove('from-folder', 'filing', 'active');
  overlay.style.display = '';
  panel.classList.remove('dossier-scanning', 'dossier-revealed');
  document.body.style.overflow = '';
  document.body.classList.remove('file-open');
  card?.classList.remove('dossier-card-open');
}

function closeDossier() {
  if (!isOpen) return;
  isOpen = false;
  const card = currentCard;
  currentCard = null;
  fields.video.replaceChildren();     // stops the sound with the file

  if (!folder?.fits()) { putAway(card); card?.focus(); return; }

  overlay.classList.add('filing');
  overlay.classList.remove('active');
  const mine = folder;
  mine.close().then(ok => {
    if (!ok || folder !== mine) return;
    putAway(card);
    card?.focus();
  });
}

// Wire up triggers: click and keyboard (Enter/Space)
document.querySelectorAll('.dossier-trigger').forEach(card => {
  card.addEventListener('click', () => openDossier(card));
  card.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openDossier(card);
    }
  });
});

// Inject source-available indicator on cards with GitHub links
document.querySelectorAll('.dossier-trigger[data-dossier-github]').forEach(card => {
  const indicator = document.createElement('span');
  indicator.className = 'source-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 00-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0020 4.77 5.07 5.07 0 0019.91 1S18.73.65 16 2.48a13.38 13.38 0 00-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 005 4.77a5.44 5.44 0 00-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 009 18.13V22"/></svg>SRC AVAILABLE';
  // Place before the arrow in declass cards, or group with status in featured cards
  const arrow = card.querySelector('.declass-card-arrow');
  const statusSpan = card.querySelector('.featured-card-status');
  const topRow = card.querySelector('.declass-card-top') || card.querySelector('.featured-card-header');
  if (arrow) {
    arrow.before(indicator);
  } else if (statusSpan) {
    const group = document.createElement('span');
    group.className = 'featured-card-header-right';
    statusSpan.replaceWith(group);
    group.appendChild(statusSpan);
    group.appendChild(indicator);
  } else if (topRow) {
    topRow.appendChild(indicator);
  }
});

// Inject demo-available indicator on cards with demo videos
document.querySelectorAll('.dossier-trigger[data-dossier-demo]').forEach(card => {
  const indicator = document.createElement('span');
  indicator.className = 'demo-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  indicator.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>WATCH DEMO';
  const arrow = card.querySelector('.declass-card-arrow');
  const topRow = card.querySelector('.declass-card-top') || card.querySelector('.featured-card-header');
  if (arrow) arrow.before(indicator);
  else if (topRow) topRow.appendChild(indicator);
});

closeBtn.addEventListener('click', closeDossier);

// Close on scrim click
overlay.addEventListener('click', e => {
  if (e.target === overlay) closeDossier();
});

// Close on Escape; Tab stays inside the open file
document.addEventListener('keydown', e => {
  if (e.key === 'Tab' && isOpen) {
    const stops = [...panel.querySelectorAll('button, a[href], video')].filter(el => el.offsetWidth);
    const first = stops[0], last = stops[stops.length - 1];
    if (!panel.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  if (e.key === 'Escape' && isOpen) closeDossier();
});

// Swipe-down to close on mobile bottom sheet — with real-time drag tracking
let swipeTouchStartY = 0;
let swipeDragging = false;

// Perform a fast swipe-close without triggering VT or full closeDossier animation
function _swipeClose() {
  if (!isOpen) return;
  isOpen = false;
  const card = currentCard;
  currentCard = null;
  fields.video.replaceChildren();
  folder?.dispose();
  folder = null;

  panel.style.transition = 'transform 0.22s cubic-bezier(0.4, 0, 1, 1)';
  panel.style.transform = 'translateY(100%)';
  overlay.classList.remove('active');

  setTimeout(() => {
    panel.style.transform = '';
    panel.style.transition = '';
    if (isOpen) return;     // another file was opened meanwhile
    putAway(card);
    if (card) card.focus();
  }, 260);
}

panel.addEventListener('touchstart', e => {
  if (!isOpen) return;
  swipeTouchStartY = e.touches[0].clientY;
  swipeDragging = false;
}, { passive: true });

panel.addEventListener('touchmove', e => {
  if (!isOpen) return;
  const dy = e.touches[0].clientY - swipeTouchStartY;
  if (dy <= 0) { swipeDragging = false; return; }
  // Only hijack the gesture when the content is scrolled to the very top
  if (inner && inner.scrollTop > 2) return;
  swipeDragging = true;
  panel.style.transition = 'none';
  panel.style.transform = `translateY(${dy}px)`;
}, { passive: true });

panel.addEventListener('touchend', e => {
  if (!swipeDragging) return;
  swipeDragging = false;
  const dy = e.changedTouches[0].clientY - swipeTouchStartY;
  if (dy > 100) {
    _swipeClose();
  } else {
    // Spring back to resting position
    panel.style.transition = 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)';
    panel.style.transform = '';
    setTimeout(() => { panel.style.transition = ''; }, 400);
  }
}, { passive: true });

panel.addEventListener('touchcancel', () => {
  if (!swipeDragging) return;
  swipeDragging = false;
  panel.style.transition = 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)';
  panel.style.transform = '';
  setTimeout(() => { panel.style.transition = ''; }, 400);
}, { passive: true });

// Intercept the browser back-button/gesture so it closes the dossier
// instead of navigating away from the page
window.addEventListener('popstate', () => {
  if (isOpen) closeDossier();
});
