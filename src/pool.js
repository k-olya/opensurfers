// Generic free-list object pool. Everything is allocated at boot; gameplay
// only ever acquires/releases — no GC pressure during long sessions.
export class Pool {
  constructor(factory, size) {
    this.free = new Array(size);
    this.all = new Array(size);
    for (let i = 0; i < size; i++) {
      const o = factory(i);
      o.visible = false;
      o.userData.inUse = false;
      this.all[i] = o;
      this.free[i] = o;
    }
    this.freeTop = size;
    this.activeCount = 0;
  }

  acquire() {
    if (this.freeTop === 0) return null;
    const o = this.free[--this.freeTop];
    o.visible = true;
    o.userData.inUse = true;
    this.activeCount++;
    return o;
  }

  release(o) {
    if (!o.userData.inUse) return;
    o.userData.inUse = false;
    o.visible = false;
    this.free[this.freeTop++] = o;
    this.activeCount--;
  }

  releaseAll() {
    while (this.freeTop < this.all.length) {
      const o = this.all[this.freeTop];
      o.visible = false;
      o.userData.inUse = false;
      this.freeTop++;
    }
    this.activeCount = 0;
  }
}