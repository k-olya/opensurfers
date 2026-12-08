// HUD + overlays. DOM is touched only when a displayed value changes, so
// long sessions never thrash layout.
export class UI {
  constructor() {
    this.$ = (id) => document.getElementById(id);
    this.el = {
      score: this.$('score'), mult: this.$('mult'), coins: this.$('coins'),
      keys: this.$('keys'), boards: this.$('boards'),
      puWrap: this.$('puWrap'), puIcon: this.$('puIcon'), puBar: this.$('puBar'),
      menu: this.$('menu'), over: this.$('over'), pauseOv: this.$('pauseOv'),
      debug: this.$('debug'), loading: this.$('loading'),
      finalScore: this.$('finalScore'), finalBest: this.$('finalBest'),
      reviveBtn: this.$('reviveBtn'), runBtn: this.$('runBtn'),
      restartBtn: this.$('restartBtn'), resumeBtn: this.$('resumeBtn'),
      pauseBtn: this.$('btnPause'), muteBtn: this.$('btnMute'),
      autoBtn: this.$('btnAuto'),
    };
    this.cache = { score: -1, mult: -1, coins: -1, keys: -1, boards: -1, pu: '' };
  }

  setLoading(p) {
    this.el.loading.textContent = `loading… ${Math.round(p * 100)}%`;
  }
  hideLoading() { this.el.loading.style.display = 'none'; }

  setScore(v) {
    if (v === this.cache.score) return;
    this.cache.score = v;
    this.el.score.textContent = String(v).padStart(6, '0');
  }
  setMult(v) {
    if (v === this.cache.mult) return;
    this.cache.mult = v;
    this.el.mult.textContent = 'x' + v;
  }
  setCoins(v) {
    if (v === this.cache.coins) return;
    this.cache.coins = v;
    this.el.coins.textContent = v;
  }
  setKeys(v) {
    if (v === this.cache.keys) return;
    this.cache.keys = v;
    this.el.keys.textContent = v;
  }
  setBoards(v) {
    if (v === this.cache.boards) return;
    this.cache.boards = v;
    this.el.boards.textContent = v;
  }

  setPower(type, remaining, total) {
    const key = type ? type + Math.ceil(remaining * 4) : '';
    if (key === this.cache.pu) return;
    this.cache.pu = key;
    if (!type) {
      this.el.puWrap.style.display = 'none';
      return;
    }
    this.el.puWrap.style.display = 'flex';
    const icons = { magnet: '🧲', jetpack: '🚀', sneakers: '👟', x2: '✨' };
    this.el.puIcon.textContent = icons[type] || '?';
    this.el.puBar.style.width = Math.max(0, remaining / total * 100) + '%';
  }

  showMenu() { this.el.menu.style.display = 'flex'; this.el.over.style.display = 'none'; this.el.pauseOv.style.display = 'none'; }
  showOver(score, best, keys) {
    this.el.menu.style.display = 'none';
    this.el.over.style.display = 'flex';
    this.el.pauseOv.style.display = 'none';
    this.el.finalScore.textContent = score;
    this.el.finalBest.textContent = best;
    this.el.reviveBtn.style.display = keys > 0 ? 'inline-block' : 'none';
  }
  showPause(on) { this.el.pauseOv.style.display = on ? 'flex' : 'none'; }
  hideMenus() {
    this.el.menu.style.display = 'none';
    this.el.over.style.display = 'none';
    this.el.pauseOv.style.display = 'none';
  }

  setDebug(on) { this.el.debug.style.display = on ? 'block' : 'none'; }
  setDebugText(t) { this.el.debug.textContent = t; }
}