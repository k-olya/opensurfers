// Fully procedural WebAudio: SFX + a light music loop. All nodes are created
// per sound and disconnected on end (no leaks over long sessions). The music
// scheduler uses a single lookahead timer, cleared on pause/stop.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicOn = false;
    this.nextNoteTime = 0;
    this.step = 0;
    this.timer = null;
    this.master = null;
  }

  ensure() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  resume() {
    if (this.ensure() && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  _env(type, f0, f1, t0, dur, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }

  _noise(t0, dur, vol, hp) {
    const ctx = this.ctx;
    const len = Math.max(1, (dur * ctx.sampleRate) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.02);
    src.onended = () => { src.disconnect(); f.disconnect(); g.disconnect(); };
  }

  sfx(name) {
    if (!this.ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case 'coin': this._env('square', 1300, 1900, t, 0.09, 0.12); break;
      case 'key': this._env('square', 900, 1400, t, 0.12, 0.14); this._env('square', 1400, 2100, t + 0.09, 0.12, 0.12); break;
      case 'jump': this._env('sine', 300, 700, t, 0.18, 0.2); break;
      case 'roll': this._noise(t, 0.15, 0.15, 600); break;
      case 'crash': this._noise(t, 0.4, 0.5, 100); this._env('sawtooth', 200, 40, t, 0.4, 0.4); break;
      case 'board': this._env('sine', 200, 500, t, 0.25, 0.25); break;
      case 'power': this._env('square', 500, 1000, t, 0.1, 0.15); this._env('square', 700, 1400, t + 0.08, 0.1, 0.15); this._env('square', 900, 1800, t + 0.16, 0.14, 0.15); break;
      case 'click': this._env('square', 600, 600, t, 0.05, 0.1); break;
    }
  }

  // ---- music: 8-step bass + hats, scheduled with lookahead ----
  startMusic() {
    if (!this.ensure() || this.musicOn) return;
    this.musicOn = true;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = setInterval(() => this._schedule(), 90);
  }

  stopMusic() {
    this.musicOn = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  _schedule() {
    if (!this.musicOn || this.muted) return;
    const ct = this.ctx.currentTime;
    const spb = 60 / 132 / 2; // 8th notes @132bpm
    while (this.nextNoteTime < ct + 0.25) {
      const s = this.step % 16;
      const bass = [55, 0, 55, 0, 65.4, 0, 49, 0, 55, 0, 55, 0, 73.4, 0, 65.4, 0][s];
      if (bass) this._env('triangle', bass, bass, this.nextNoteTime, spb * 0.9, 0.16);
      if (s % 2 === 1) this._noise(this.nextNoteTime, 0.03, 0.05, 6000);
      if (s === 0 || s === 8) this._env('sine', 120, 45, this.nextNoteTime, 0.12, 0.3);
      this.nextNoteTime += spb;
      this.step++;
    }
  }
}