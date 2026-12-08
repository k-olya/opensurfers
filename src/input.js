// Input: keyboard + touch swipes. Listeners bound once at boot; handlers are
// plain function references (no closures allocated per event).
export class Input {
  constructor() {
    this.h = null; // {left,right,jump,roll,board,pause}
    this.touchX = 0;
    this.touchY = 0;
    this.touchT = 0;
    this.lastTap = 0;
  }

  init(handlers) {
    this.h = handlers;
    addEventListener('keydown', onKey);
    addEventListener('touchstart', onTouchStart, { passive: false });
    addEventListener('touchmove', onTouchMove, { passive: false });
    addEventListener('touchend', onTouchEnd, { passive: false });
    // keep refs so module-scope handlers can reach instance state
    Input.inst = this;
  }
}
Input.inst = null;

function onKey(e) {
  const h = Input.inst.h;
  if (!h) return;
  switch (e.code) {
    case 'ArrowLeft': case 'KeyA': h.left(); e.preventDefault(); break;
    case 'ArrowRight': case 'KeyD': h.right(); e.preventDefault(); break;
    case 'ArrowUp': case 'KeyW': case 'Space': h.jump(); e.preventDefault(); break;
    case 'ArrowDown': case 'KeyS': h.roll(); e.preventDefault(); break;
    case 'KeyB': case 'KeyH': h.board(); break;
    case 'KeyT': h.auto(); break;
    case 'KeyP': case 'Escape': h.pause(); break;
    case 'F3': h.debug(); e.preventDefault(); break;
    case 'KeyM': h.mute(); break;
  }
}

function onTouchStart(e) {
  // let HUD buttons receive their taps
  if (e.target && e.target.closest && e.target.closest('.hud')) return;
  const t = e.changedTouches[0];
  const inst = Input.inst;
  inst.touchX = t.clientX;
  inst.touchY = t.clientY;
  inst.touchT = performance.now();
  const now = inst.touchT;
  if (now - inst.lastTap < 300) { inst.h.board(); inst.lastTap = 0; }
  else inst.lastTap = now;
  e.preventDefault();
}

function onTouchMove(e) { e.preventDefault(); }

function onTouchEnd(e) {
  if (e.target && e.target.closest && e.target.closest('.hud')) return;
  const inst = Input.inst;
  const h = inst.h;
  const t = e.changedTouches[0];
  const dx = t.clientX - inst.touchX;
  const dy = t.clientY - inst.touchY;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  if (Math.max(adx, ady) < 24) return; // tap, not swipe
  if (adx > ady) {
    if (dx > 0) h.right(); else h.left();
  } else {
    if (dy < 0) h.jump(); else h.roll();
  }
  e.preventDefault();
}