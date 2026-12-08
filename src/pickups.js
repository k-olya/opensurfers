import { CFG } from './config.js';
import { Pool } from './pool.js';

const PU_TYPES = ['magnet', 'jetpack', 'sneakers', 'x2'];
const PU_MODEL = {
  magnet: 'power_magnet', jetpack: 'power_jetpack',
  sneakers: 'power_sneakers', x2: 'power_x2',
};

export class Pickups {
  constructor(scene, models) {
    this.scene = scene;
    this.models = models;

    this.coinPool = new Pool(() => {
      const c = models.instantiate('coin');
      scene.add(c);
      return c;
    }, CFG.pools.coins);

    this.keyPool = new Pool(() => {
      const k = models.instantiate('key');
      scene.add(k);
      return k;
    }, 2);

    // one persistent instance per power-up type (toggled by visibility)
    this.puInsts = {};
    for (const t of PU_TYPES) {
      const m = models.instantiate(PU_MODEL[t]);
      m.visible = false;
      scene.add(m);
      this.puInsts[t] = m;
    }
    this.puActive = { magnet: null, jetpack: null, sneakers: null, x2: null };

    this.coins = [];   // {obj, x, y, z}
    this.pus = [];     // {obj, type, x, y, z}
    this.keys = [];    // {obj, x, y, z}
    this.puTimer = 20;
    this.keyDist = 0;
  }

  reset() {
    for (const c of this.coins) this.coinPool.release(c.obj);
    for (const k of this.keys) this.keyPool.release(k.obj);
    for (const t of PU_TYPES) {
      this.puActive[t] = null;
      this.puInsts[t].visible = false;
    }
    this.coins.length = 0;
    this.pus.length = 0;
    this.keys.length = 0;
    this.puTimer = 20;
    this.keyDist = 0;
  }

  coinLine(x, z, n) {
    for (let i = 0; i < n; i++) this.spawnCoin(x, z - i * 2.2, 1.0);
  }

  coinArc(x, z) {
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      this.spawnCoin(x, z - 3 + i * 1.5, 1.0 + Math.sin(t * Math.PI) * 1.6);
    }
  }

  spawnCoin(x, z, y) {
    const obj = this.coinPool.acquire();
    if (!obj) return;
    obj.position.set(x, y, z);
    this.coins.push({ obj, x, y, z });
  }

  spawnPower(type, x, z) {
    const m = this.puInsts[type];
    if (this.puActive[type]) return; // already on field
    this.puActive[type] = { type, x, y: 1.2, z };
    m.visible = true;
    m.position.set(x, 1.2, z);
    this.pus.push(this.puActive[type]);
  }

  spawnKey(x, z) {
    const obj = this.keyPool.acquire();
    if (!obj) return;
    obj.position.set(x, 1.2, z);
    this.keys.push({ obj, x, y: 1.2, z });
  }

  update(dz, dt, t, player, onCollect, runDist) {
    // ---- coins ----
    const magnet = player.magnetT > 0;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += dz;
      if (magnet && c.z > -16 && c.z < 4) {
        const k = Math.min(1, dt * 8);
        c.x += (player.x - c.x) * k;
        c.y += (player.y + 0.9 - c.y) * k;
      }
      c.obj.position.set(c.x, c.y, c.z);
      c.obj.rotation.y += dt * 5;
      if (Math.abs(c.z) < 1.1 && Math.abs(c.x - player.x) < 1.0 &&
          Math.abs(c.y - (player.y + 0.8)) < 1.4) {
        onCollect('coin', c.x, c.y, c.z);
        this.coinPool.release(c.obj);
        this.coins.splice(i, 1);
        continue;
      }
      if (c.z > CFG.despawnZ) {
        this.coinPool.release(c.obj);
        this.coins.splice(i, 1);
      }
    }

    // ---- power-ups ----
    for (let i = this.pus.length - 1; i >= 0; i--) {
      const p = this.pus[i];
      p.z += dz;
      p.y = 1.2 + Math.sin(t * 3 + i) * 0.15;
      const m = this.puInsts[p.type];
      m.position.set(p.x, p.y, p.z);
      m.rotation.y += dt * 2.5;
      let gone = false;
      if (Math.abs(p.z) < 1.2 && Math.abs(p.x - player.x) < 1.1 &&
          Math.abs(p.y - (player.y + 0.9)) < 1.6) {
        onCollect('power:' + p.type, p.x, p.y, p.z);
        gone = true;
      } else if (p.z > CFG.despawnZ) {
        gone = true;
      }
      if (gone) {
        this.puActive[p.type] = null;
        m.visible = false;
        this.pus.splice(i, 1);
      }
    }

    // ---- keys ----
    for (let i = this.keys.length - 1; i >= 0; i--) {
      const k = this.keys[i];
      k.z += dz;
      k.obj.position.set(k.x, k.y + Math.sin(t * 3) * 0.1, k.z);
      k.obj.rotation.y += dt * 3;
      if (Math.abs(k.z) < 1.2 && Math.abs(k.x - player.x) < 1.1) {
        onCollect('key', k.x, k.y, k.z);
        this.keyPool.release(k.obj);
        this.keys.splice(i, 1);
        continue;
      }
      if (k.z > CFG.despawnZ) {
        this.keyPool.release(k.obj);
        this.keys.splice(i, 1);
      }
    }

    // ---- spawn scheduling ----
    this.puTimer -= dt;
    if (this.puTimer <= 0) {
      this.puTimer = 25 + Math.random() * 15;
      this.spawnPower(PU_TYPES[(Math.random() * PU_TYPES.length) | 0],
        CFG.laneX[(Math.random() * 3) | 0], CFG.spawnZ + 40);
    }
    this.keyDist += dz;
    if (this.keyDist > CFG.keyEveryM) {
      this.keyDist = 0;
      this.spawnKey(CFG.laneX[(Math.random() * 3) | 0], CFG.spawnZ + 50);
    }
  }
}