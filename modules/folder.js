/* ─── OPENING A CASE FILE ─── */
/* The card lifts off its place, tips back, and its cover falls open towards you,
   hinged along the bottom like any folder with its tab on top. Sheets rise out of
   the top, and the first one flies over to become the page you read. Closing runs the same animations backwards.

   Three layers share one tilt: the back of the folder, the sheet, the cover. They
   are separate so the sheet can sit between the other two and still leave. */

const OPEN_MS = 1150;
const CLOSE_RATE = 1.75;
const TILT = 'rotateX(30deg) rotateY(-6deg) rotateZ(-4deg)';
const FLAT = 'rotateX(0deg) rotateY(0deg) rotateZ(0deg)';
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const SWING = 'cubic-bezier(0.5, 0, 0.15, 1)';

const div = (cls, parent) => {
  const el = document.createElement('div');
  el.className = cls;
  parent.appendChild(el);
  return el;
};

/* A picture of the card for the cover, with the sizes it has right now: some of
   its type is set by where it lives, which the copy does not share. */
function copyFace(card, face, zoom) {
  const file = div(card.closest('.casefile').className.replace(/\b(fl-item|reveal|visible)\b/g, ''), face);
  const body = div('casefile-btn', file);
  body.innerHTML = card.innerHTML;
  const from = card.querySelectorAll('*'), to = body.querySelectorAll('*');
  from.forEach((el, i) => {
    const cs = getComputedStyle(el);
    to[i].style.fontSize = cs.fontSize;
    to[i].style.letterSpacing = cs.letterSpacing;
  });
  body.style.padding = getComputedStyle(card).padding;
  file.style.zoom = zoom;
}

export function openFolder(card, overlay, panel) {
  const W = window.innerWidth, H = window.innerHeight;
  const seen = card.offsetWidth > 0 && !card.closest('[data-culled]');
  const w0 = card.offsetWidth || 420, h0 = card.offsetHeight || 250;
  const at = seen ? card.getBoundingClientRect() : null;
  const page = panel.getBoundingClientRect();
  const sheetBox = { w: page.width, h: page.height };
  const side = page.width < W * 0.8;               // page beside the folder, or rising from below
  const sheetX = page.left + page.width / 2;
  const sheetY = page.top + page.height / 2;

  // where the folder comes to rest: above the middle, because the cover needs room below
  const free = side ? page.left : W;
  const w = side ? Math.min(free * 0.7, 480, H * 0.72) : Math.min(W * 0.72, 320);
  const zoom = w / w0;
  const h = h0 * zoom;
  const x = free * 0.5, y = H * (side ? 0.42 : 0.32);

  const stage = div('folder-stage', overlay);
  stage.setAttribute('aria-hidden', 'true');
  const layer = cls => {
    const el = div(cls, stage);
    el.style.cssText = `width:${w}px;height:${h}px;left:${x - w / 2}px;top:${y - h / 2}px`;
    return el;
  };
  const back = layer('folder-back');
  back.style.setProperty('--cf', getComputedStyle(card.closest('.casefile')).getPropertyValue('--cf'));
  div('folder-tab', back).textContent = card.querySelector('.manifest-filenum').textContent;
  const loose = [div('folder-sheet', back), div('folder-sheet', back)];

  const sheet = div('folder-sheet folder-sheet--top', stage);
  sheet.style.cssText = `width:${sheetBox.w}px;height:${sheetBox.h}px;left:${sheetX - sheetBox.w / 2}px;top:${sheetY - sheetBox.h / 2}px`;
  const blank = div('folder-blank', sheet);       // clean paper, ready for the page's own text

  const front = layer('folder-front');
  const flap = div('folder-flap', front);
  copyFace(card, div('folder-face', flap), zoom);
  div('folder-inside', flap);

  // start exactly over the card; opened from the radar, rise out of the radar instead
  const start = at
    ? { x: at.left + at.width / 2 - x, y: at.top + at.height / 2 - y, s: at.width / w, o: 1 }
    : { x: 0, y: H * 0.12, s: 0.35, o: 0 };

  const runs = [];
  const run = (el, frames, opts = {}) => {
    const a = el.animate(frames, { duration: OPEN_MS, fill: 'both', ...opts });
    runs.push(a);
    return a;
  };

  const lifted = `translate3d(0, 0, 0) ${TILT} scale(1)`;
  for (const el of [back, front]) {
    run(el, [
      { transform: `translate3d(${start.x}px, ${start.y}px, 0) ${FLAT} scale(${start.s})`, opacity: start.o, easing: OUT },
      { transform: lifted, opacity: 1, offset: 0.45 },
      { transform: lifted, opacity: 1 },
    ]);
  }
  run(flap, [
    { transform: 'rotateX(0deg)', offset: 0 },
    { transform: 'rotateX(0deg)', offset: 0.22, easing: SWING },
    { transform: 'rotateX(-168deg)', offset: 0.62 },
    { transform: 'rotateX(-162deg)', offset: 0.7 },    // the board gives a little as it lands
    { transform: 'rotateX(-168deg)', offset: 0.8 },
    { transform: 'rotateX(-168deg)' },
  ]);
  [['-6%, -34%', -5], ['6%, -20%', 4]].forEach(([to, turn], i) => run(loose[i], [
    { transform: 'translate(0, 0) rotate(0deg)', offset: 0 },
    { transform: 'translate(0, 0) rotate(0deg)', offset: 0.42 + i * 0.05, easing: OUT },
    { transform: `translate(${to}) rotate(${turn}deg)` },
  ]));

  // once the page is out to be read, the loose sheets fall into shade
  for (const el of loose) run(el, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 0.66 }], { pseudoElement: '::after' });

  // the top sheet rides inside the folder until the cover is out of the way
  const sx = (w * 0.93) / sheetBox.w, sy = (h * 0.9) / sheetBox.h;
  const dx = x - sheetX, dy = y - sheetY;
  const inside = `translate3d(${dx}px, ${dy}px, 0) ${TILT} scale(${sx}, ${sy})`;
  run(sheet, [
    { transform: `translate3d(${dx + start.x}px, ${dy + start.y}px, 0) ${FLAT} scale(${sx * start.s}, ${sy * start.s})`, opacity: start.o, easing: OUT },
    { transform: inside, opacity: 1, offset: 0.45 },
    { transform: inside, opacity: 1, offset: 0.48, easing: 'cubic-bezier(0.3, 0, 0.5, 1)' },
    { transform: `translate3d(${dx * 0.94}px, ${dy - h * 0.62}px, 0) rotateX(16deg) rotateY(-4deg) rotateZ(-1deg) scale(${sx * 1.02}, ${sy * 1.25})`, opacity: 1, offset: 0.66, easing: SWING },
    { transform: `translate3d(0, 0, 0) ${FLAT} scale(1, 1)`, opacity: 1 },
  ]);
  // under the cover while it is shut, over it once it leaves
  run(sheet, [{ zIndex: 0 }, { zIndex: 0, offset: 0.65, easing: 'step-start' }, { zIndex: 2, offset: 0.66 }, { zIndex: 2 }]);
  run(blank, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }]);

  if (seen) card.closest('.casefile').classList.add('is-out');

  let gone = false;
  const dispose = () => {
    if (gone) return;
    gone = true;
    runs.forEach(a => a.cancel());
    stage.remove();
    card.closest('.casefile').classList.remove('is-out');
  };
  const settled = () => Promise.all(runs.map(a => a.finished)).then(() => !gone, () => false);

  return {
    opened: settled(),
    dispose,
    // resized since: the sheet no longer lines up with the panel
    fits: () => !gone && W === window.innerWidth && H === window.innerHeight,
    close() {
      runs.forEach(a => { a.updatePlaybackRate(-CLOSE_RATE); a.play(); });
      return settled().then(ok => { dispose(); return ok; });
    },
  };
}
