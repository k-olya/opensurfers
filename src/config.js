// All tunables in one place. World moves toward the player (player stays near
// origin) so coordinates never grow unbounded — safe for multi-hour sessions.
export const CFG = {
  laneX: [-2.2, 0, 2.2],

  // world treadmill
  segLen: 12,
  segCount: 16,          // 16 * 12 = 192 m of track resident
  spawnZ: -170,          // where entities enter
  despawnZ: 24,          // where entities are recycled (behind camera)

  // speed curve (caps ~3 min like the original)
  speedStart: 10,
  speedMax: 26,
  rampTime: 180,

  // player physics
  gravity: -32,
  jumpVel: 11,
  jumpVelSneakers: 16,
  rollTime: 0.6,
  laneSnap: 10,          // lane lerp rate
  playerHeight: 1.5,
  playerHalfW: 0.35,

  // camera
  camY: 4.4, camZ: 7.4, camLookY: 1.7, camLookZ: -8,
  fovBase: 58, fovMax: 68,

  fog: { color: 0x9ad7f0, near: 70, far: 165 },
  sky: 0x8fd3f4,

  // scoring
  multPerTier: 250,      // metres per multiplier tier
  multMax: 10,

  pools: {
    trains: 9, barriers: 8, lowbars: 8,
    coins: 150, powerups: 4, props: 42, particles: 90,
  },

  // power-up durations (s)
  puTime: { magnet: 9, jetpack: 7, sneakers: 9, x2: 10 },

  hoverboard: { start: 2, max: 5, time: 12, everyM: 500 },

  keyEveryM: 600,

  trainColors: [0xd93a2b, 0xe8762c, 0x3a6fe8, 0x3fa65c, 0xc7ccd4],
};