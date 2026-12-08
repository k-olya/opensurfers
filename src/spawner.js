import { CFG } from './config.js';
import { Pool } from './pool.js';

const TRAIN_LEN = 7.2;

// Pattern-based obstacle director. Every generated layout keeps at least one
// fully survivable lane; difficulty scales with distance.
export class Spawner {
  constructor(scene, models, pickups) {
    this.scene = scene;
    this.models = models;
    this.pickups = pickups;

    this.trainPool = new Pool(() => {
      const t = models.instantiate('train');
      models.recolorTrain(t);
      scene.add(t);
      return t;
    }, CFG.pools.trains);

    this.barrierPool = new Pool(() => {
      const b = models.instantiate('barrier');
      scene.add(b);
      return b;
    }, CFG.pools.barriers);

    this.lowbarPool = new Pool(() => {
      const b = models.instantiate('lowbar');
      scene.add(b);
      return b;
    }, CFG.pools.lowbars);

    this.active = [];   // {obj,type,lane,z,extra,dead}
    this.lastPatternZ = -110;
    this.rngSeed = 1;
  }

  reset() {
    for (const a of this.active) this.release(a);
    this.active.length = 0;
    this.lastPatternZ = -110;
  }

  release(a) {
    if (a.type === 'train') this.trainPool.release(a.obj);
    else if (a.type === 'barrier') this.barrierPool.release(a.obj);
    else this.lowbarPool.release(a.obj);
  }

  difficulty(dist) {
    return Math.min(1, dist / 2500);
  }

  spawnObstacle(type, lane, z, extra = 0) {
    const pool = type === 'train' ? this.trainPool
      : type === 'barrier' ? this.barrierPool : this.lowbarPool;
    const obj = pool.acquire();
    if (!obj) return null;
    if (type === 'train') this.models.recolorTrain(obj);
    obj.position.set(CFG.laneX[lane], 0, z);
    obj.rotation.set(0, 0, 0);
    const a = { obj, type, lane, z, extra, dead: false };
    this.active.push(a);
    return a;
  }

  // ---- pattern templates ----------------------------------------------------
  // each returns depth (m) and places entities relative to z0 (front edge)
  genPattern(z0, d) {
    const r = Math.random;
    const lane = () => (r() * 3) | 0;
    const pick = (arr) => arr[(r() * arr.length) | 0];

    const roll = r();
    let depth = 10;
    let freeLane = lane();

    if (roll < 0.16 + d * 0.1) {
      // two trains, one free lane
      const l1 = (freeLane + 1 + ((r() * 2) | 0)) % 3;
      const l2 = (l1 + 1 + ((r() * 2) | 0)) % 3;
      if (l1 !== l2 && l1 !== freeLane && l2 !== freeLane) {
        this.spawnObstacle('train', l1, z0 - TRAIN_LEN / 2);
        this.spawnObstacle('train', l2, z0 - TRAIN_LEN / 2 - r() * 6);
        depth = 16;
      }
    } else if (roll < 0.34) {
      // train + barrier
      const l1 = (freeLane + 1) % 3, l2 = (freeLane + 2) % 3;
      this.spawnObstacle('train', l1, z0 - TRAIN_LEN / 2);
      this.spawnObstacle('barrier', l2, z0 - 2 - r() * 4);
      depth = 12;
    } else if (roll < 0.5) {
      // jump row: barriers in two lanes
      const l1 = (freeLane + 1) % 3, l2 = (freeLane + 2) % 3;
      this.spawnObstacle('barrier', l1, z0 - 1);
      this.spawnObstacle('barrier', l2, z0 - 1);
      depth = 6;
      this.pickups.coinArc(CFG.laneX[freeLane], z0 - 1);
    } else if (roll < 0.64) {
      // roll row: low bars in two lanes
      const l1 = (freeLane + 1) % 3, l2 = (freeLane + 2) % 3;
      this.spawnObstacle('lowbar', l1, z0 - 1);
      this.spawnObstacle('lowbar', l2, z0 - 1);
      depth = 6;
    } else if (roll < 0.8) {
      // single train + lowbar
      const l1 = (freeLane + 1 + ((r() * 2) | 0)) % 3;
      if (l1 === freeLane) l1 = (l1 + 1) % 3;
      const l2 = (l1 + 1) % 3;
      this.spawnObstacle('train', l1, z0 - TRAIN_LEN / 2);
      this.spawnObstacle('lowbar', l2, z0 - 3);
      depth = 12;
    } else if (roll < 0.92) {
      // oncoming train
      let l = lane();
      while (l === freeLane) l = (l + 1) % 3;
      this.spawnObstacle('train', l, z0 - TRAIN_LEN / 2, 9 + d * 5);
      depth = 14;
    } else {
      // staggered trains
      const l1 = (freeLane + 1) % 3, l2 = (freeLane + 2) % 3;
      this.spawnObstacle('train', l1, z0 - TRAIN_LEN / 2);
      this.spawnObstacle('train', l2, z0 - 14);
      depth = 22;
    }

    // coin line in the free lane
    this.pickups.coinLine(CFG.laneX[freeLane], z0 - 2, 8);
    return depth;
  }

  update(dz, dt, dist) {
    this.lastPatternZ += dz;
    if (this.lastPatternZ > -112) {
      const d = this.difficulty(dist);
      const depth = this.genPattern(CFG.spawnZ, d);
      this.lastPatternZ = CFG.spawnZ - depth - (16 + d * 14 + Math.random() * 10);
    }

    // move + cull
    for (let i = this.active.length - 1; i >= 0; i--) {
      const a = this.active[i];
      a.z += dz;
      if (a.extra > 0) a.z += a.extra * dt; // oncoming trains close faster
      a.obj.position.z = a.z;
      if (a.z - (a.type === 'train' ? TRAIN_LEN : 1) > CFG.despawnZ) {
        this.release(a);
        this.active.splice(i, 1);
      }
    }
  }
}