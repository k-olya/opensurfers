import * as THREE from 'three';
import { CFG } from './config.js';

const GROUND_Y = 0.16;

export class Player {
  constructor(scene, models) {
    this.scene = scene;
    this.models = models;

    this.root = models.instantiate('character');
    this.j = {
      torso: models.joint(this.root, 'torso'),
      head: models.joint(this.root, 'head'),
      armL: models.joint(this.root, 'arm_l'),
      armR: models.joint(this.root, 'arm_r'),
      legL: models.joint(this.root, 'leg_l'),
      legR: models.joint(this.root, 'leg_r'),
    };
    scene.add(this.root);

    this.board = models.instantiate('hoverboard');
    this.board.position.y = 0.06;
    this.board.visible = false;
    this.root.add(this.board);

    // blob shadow fallback (used when shadows off)
    this.reset();
  }

  reset() {
    this.lane = 1;
    this.x = 0;
    this.y = GROUND_Y;
    this.vy = 0;
    this.onGround = true;
    this.rollT = 0;
    this.runPhase = 0;
    this.lean = 0;

    this.boardCount = CFG.hoverboard.start;
    this.boardT = 0;
    this.magnetT = 0;
    this.jetpackT = 0;
    this.sneakersT = 0;
    this.x2T = 0;

    this.root.position.set(0, GROUND_Y, 0);
    this.root.rotation.set(0, 0, 0);
    this.board.visible = false;
    this.root.visible = true;
  }

  get rolling() { return this.rollT > 0; }
  get height() { return this.rolling ? 0.7 : CFG.playerHeight; }

  moveLeft() { if (this.lane > 0) this.lane--; }
  moveRight() { if (this.lane < 2) this.lane++; }

  jump() {
    if (this.jetpackT > 0) return;
    if (this.onGround) {
      this.vy = this.sneakersT > 0 ? CFG.jumpVelSneakers : CFG.jumpVel;
      this.onGround = false;
      this.rollT = 0;
      return 'jump';
    }
    return null;
  }

  roll() {
    if (this.onGround) {
      this.rollT = CFG.rollTime;
      return 'roll';
    }
    this.vy = Math.min(this.vy, -14); // air-dive
    return 'dive';
  }

  useBoard() {
    if (this.boardCount <= 0 || this.boardT > 0) return false;
    this.boardCount--;
    this.boardT = CFG.hoverboard.time;
    this.board.visible = true;
    return true;
  }

  // Returns 'crash' handled by caller; here we only do motion+anim.
  update(dt, speed, t) {
    // power timers
    if (this.boardT > 0) this.boardT -= dt;
    if (this.magnetT > 0) this.magnetT -= dt;
    if (this.sneakersT > 0) this.sneakersT -= dt;
    if (this.x2T > 0) this.x2T -= dt;
    if (this.boardT <= 0 && this.board.visible) this.board.visible = false;

    // jetpack flight
    if (this.jetpackT > 0) {
      this.jetpackT -= dt;
      const targetY = 4.6;
      this.y += (targetY - this.y) * Math.min(1, dt * 6);
      this.vy = 0;
      this.onGround = false;
      if (this.jetpackT <= 0) { this.vy = 0; }
    } else {
      // lateral
      const tx = CFG.laneX[this.lane];
      this.x += (tx - this.x) * Math.min(1, dt * CFG.laneSnap);
      // vertical
      if (!this.onGround) {
        this.vy += CFG.gravity * dt;
        this.y += this.vy * dt;
        if (this.y <= GROUND_Y) {
          this.y = GROUND_Y;
          this.vy = 0;
          this.onGround = true;
        }
      }
    }

    if (this.rollT > 0) this.rollT -= dt;

    // ---- procedural animation ----
    const j = this.j;
    const flying = this.jetpackT > 0;
    const boarding = this.boardT > 0;

    if (this.onGround && !this.rolling && !flying && !boarding) {
      this.runPhase += dt * (4.5 + speed * 0.55);
      const s = Math.sin(this.runPhase);
      const c = Math.cos(this.runPhase);
      j.legL.rotation.x = s * 0.95;
      j.legR.rotation.x = -s * 0.95;
      j.armL.rotation.x = -s * 0.85;
      j.armR.rotation.x = s * 0.85;
      j.armL.rotation.z = 0.12;
      j.armR.rotation.z = -0.12;
      j.torso.rotation.x = 0.14;
      j.torso.position.y = 0.80 + Math.abs(c) * 0.05;
      j.head.rotation.x = -0.1;
    } else if (this.rolling) {
      const k = 1 - this.rollT / CFG.rollTime;
      j.torso.rotation.x = -k * Math.PI * 2 * 0.9 - 0.2;
      j.legL.rotation.x = 0.9;
      j.legR.rotation.x = 0.7;
      j.armL.rotation.x = 0.8;
      j.armR.rotation.x = 0.8;
      j.torso.position.y = 0.62;
    } else if (flying) {
      j.legL.rotation.x = 0.25;
      j.legR.rotation.x = -0.15;
      j.armL.rotation.x = -2.6;
      j.armR.rotation.x = -2.6;
      j.torso.rotation.x = 0.05;
      j.torso.position.y = 0.80;
    } else if (boarding) {
      j.legL.rotation.x = 0.18;
      j.legR.rotation.x = -0.12;
      j.armL.rotation.x = -0.3;
      j.armR.rotation.x = 0.3;
      j.armL.rotation.z = 0.5;
      j.armR.rotation.z = -0.5;
      j.torso.rotation.x = 0.1;
      j.torso.position.y = 0.74 + Math.sin(t * 6) * 0.02;
    } else {
      // airborne
      j.legL.rotation.x = -0.55;
      j.legR.rotation.x = 0.35;
      j.armL.rotation.x = -0.6;
      j.armR.rotation.x = -0.6;
      j.torso.rotation.x = 0.2;
      j.torso.position.y = 0.80;
    }

    // lean into lane changes
    const tx = CFG.laneX[this.lane];
    this.lean += ((tx - this.x) * 0.22 - this.lean) * Math.min(1, dt * 10);
    this.root.rotation.z = -this.lean;
    this.root.rotation.y = this.lean * 0.6;

    this.root.position.x = this.x;
    this.root.position.y = this.y;
  }
}