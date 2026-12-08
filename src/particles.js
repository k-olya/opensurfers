import * as THREE from 'three';
import { CFG } from './config.js';
import { Pool } from './pool.js';

// Fixed-size sprite particle pool for coin sparkles / dust. Texture and
// materials created once at boot; zero allocations afterwards.
export class Particles {
  constructor(scene) {
    this.scene = scene;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(canvas);

    this.mats = {};
    const mk = (color) => new THREE.SpriteMaterial({
      map: tex, color, transparent: true, depthWrite: false,
    });
    this.mats.gold = mk(0xffd54a);
    this.mats.white = mk(0xffffff);
    this.mats.red = mk(0xff5544);
    this.mats.blue = mk(0x55aaff);

    this.pool = new Pool(() => {
      // one material per sprite (created once at boot) so per-particle
      // opacity never fights over a shared material
      const s = new THREE.Sprite(this.mats.gold.clone());
      scene.add(s);
      return s;
    }, CFG.pools.particles);

    this.list = []; // {spr, vx, vy, vz, life, maxLife}
  }

  burst(x, y, z, kind, n) {
    for (let i = 0; i < n; i++) {
      const s = this.pool.acquire();
      if (!s) return;
      s.material.color.set(((this.mats[kind] || this.mats.gold).color));
      s.material.opacity = 1;
      s.position.set(x, y, z);
      const sc = 0.25 + Math.random() * 0.3;
      s.scale.setScalar(sc);
      this.list.push({
        spr: s,
        vx: (Math.random() - 0.5) * 5,
        vy: 2 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 5,
        life: 0.5 + Math.random() * 0.3,
        maxLife: 0.8,
      });
    }
  }

  update(dt, dz) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pool.release(p.spr);
        this.list.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.spr.position.x += p.vx * dt;
      p.spr.position.y += p.vy * dt;
      p.spr.position.z += p.vz * dt + dz * 0.4;
      const k = p.life / p.maxLife;
      p.spr.material.opacity = k; // shared mat opacity flicker is fine
      p.spr.scale.setScalar(0.3 * k + 0.1);
    }
  }

  reset() {
    for (const p of this.list) this.pool.release(p.spr);
    this.list.length = 0;
  }
}