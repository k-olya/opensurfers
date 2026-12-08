// Simple autopilot. It only reads the same world state a human player can
// see and issues the same inputs (lane change / jump / roll / hoverboard) —
// no cheating. It plans lanes from time-to-arrival of threats and times
// jumps/rolls from physics windows, so it survives long runs and, when
// everything is safe, occasionally detours to grab coins.
import { CFG } from './config.js';

export class Bot {
  constructor() {
    this.targetLane = 1;
    this.laneCd = 0;
    this.jumpCd = 0;
    this.rollCd = 0;
    this.decideCd = 0;
    this.coinCd = 0;
  }

  reset() {
    this.targetLane = 1;
    this.laneCd = this.jumpCd = this.rollCd = 0;
    this.decideCd = 0;
    this.coinCd = 0;
  }

  // g = { player, spawner, pickups, speed, left, right, jump, roll, board }
  update(dt, g) {
    const p = g.player, sp = g.spawner, speed = g.speed;
    if (this.laneCd > 0) this.laneCd -= dt;
    if (this.jumpCd > 0) this.jumpCd -= dt;
    if (this.rollCd > 0) this.rollCd -= dt;
    if (this.decideCd > 0) this.decideCd -= dt;
    if (this.coinCd > 0) this.coinCd -= dt;

    // ---- per-lane time-to-arrival of each threat type ----
    const trainTta = [9, 9, 9];
    const barrierTta = [9, 9, 9];
    const lowbarTta = [9, 9, 9];
    for (const a of sp.active) {
      const d = -a.z;
      if (d < -3 || d > 95) continue;
      const closing = Math.max(6, speed + (a.extra || 0));
      const t = d / closing;
      if (a.type === 'train') {
        if (t < trainTta[a.lane]) trainTta[a.lane] = t;
      } else if (a.type === 'barrier') {
        if (t < barrierTta[a.lane]) barrierTta[a.lane] = t;
      } else {
        if (t < lowbarTta[a.lane]) lowbarTta[a.lane] = t;
      }
    }

    const cur = p.lane;

    // ---- reactive actions (physics-timed) ----
    if (p.onGround) {
      // jump windows: feet clear the barrier top only ~0.1–0.6 s into the
      // jump, so commit between ~0.25 s and ~0.5 s before impact
      if (this.jumpCd <= 0 && barrierTta[cur] > 0.25 && barrierTta[cur] < 0.5) {
        g.jump();
        this.jumpCd = 0.6;
      } else if (this.rollCd <= 0 && lowbarTta[cur] > 0.05 && lowbarTta[cur] < 0.5) {
        g.roll();
        this.rollCd = 0.75;
      }
    }

    // ---- lane planning (throttled) ----
    if (this.decideCd <= 0) {
      this.decideCd = 0.12;
      const curBlocked = trainTta[cur] < 1.3;
      if (curBlocked) {
        // pick the lane with the latest-arriving train
        let best = -1, bestScore = trainTta[cur];
        for (let l = 0; l < 3; l++) {
          if (l === cur) continue;
          const s = Math.min(trainTta[l], 8);
          if (s > bestScore) { bestScore = s; best = l; }
        }
        if (best >= 0) this.targetLane = best;
      } else if (this.coinCd <= 0) {
        // safe: occasionally detour toward coins / power-ups
        const coins = this.laneCounts(g.pickups.coins);
        const best = this.bestDetour(coins, trainTta, barrierTta, lowbarTta, cur);
        if (best >= 0 && coins[best] >= 4) {
          this.targetLane = best;
          this.coinCd = 2.0;
        }
      }
      // last-resort hoverboard: every lane blocked and a train is on us
      if (trainTta[cur] < 0.5 &&
          trainTta[0] < 0.9 && trainTta[1] < 0.9 && trainTta[2] < 0.9 &&
          p.boardCount > 0 && p.boardT <= 0) {
        g.board();
      }
    }

    // ---- execute one lane step toward the target ----
    if (this.laneCd <= 0 && p.lane !== this.targetLane) {
      if (p.lane < this.targetLane) g.right();
      else g.left();
      this.laneCd = 0.26;
      this.targetLane = p.lane; // re-evaluate after each step
    }
  }

  laneCounts(coins) {
    const counts = [0, 0, 0];
    for (const c of coins) {
      if (c.z > -2 || c.z < -35) continue;
      let l = 0;
      if (Math.abs(c.x - CFG.laneX[1]) < Math.abs(c.x - CFG.laneX[l])) l = 1;
      if (Math.abs(c.x - CFG.laneX[2]) < Math.abs(c.x - CFG.laneX[l])) l = 2;
      counts[l]++;
    }
    return counts;
  }

  bestDetour(coins, trainTta, barrierTta, lowbarTta, cur) {
    let best = -1, bestScore = 0;
    for (let l = 0; l < 3; l++) {
      if (l === cur || coins[l] < 4) continue;
      if (trainTta[l] < 2.2 || barrierTta[l] < 1.0 || lowbarTta[l] < 1.0) continue;
      if (coins[l] > bestScore) { bestScore = coins[l]; best = l; }
    }
    return best;
  }
}