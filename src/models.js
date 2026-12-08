import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CFG } from './config.js';

// GLB templates loaded once at boot. Runtime clones share geometry+material
// references, so spawning entities never allocates GPU resources.
export class Models {
  constructor() {
    this.templates = {};   // name -> Object3D (scene root child)
    this.trainBodyMats = [];
    this.shadows = true;
  }

  async load(onProgress) {
    const loader = new GLTFLoader();
    const names = [
      'character', 'guard', 'dog', 'train', 'barrier', 'lowbar',
      'coin', 'power_magnet', 'power_jetpack', 'power_sneakers',
      'power_x2', 'hoverboard', 'key', 'tree', 'building_a',
      'building_b', 'lamp', 'fence',
    ];
    let done = 0;
    await Promise.all(names.map((name) => new Promise((resolve, reject) => {
      loader.load(`assets/${name}.glb`, (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        this.templates[name] = root;
        done++;
        if (onProgress) onProgress(done / names.length);
        resolve();
      }, undefined, reject);
    })));

    // pre-built material variants for train bodies (shared, tiny program count)
    for (const c of CFG.trainColors) {
      this.trainBodyMats.push(new THREE.MeshLambertMaterial({ color: c }));
    }
    this.trainBodyMats.push(new THREE.MeshLambertMaterial({ color: 0xc7ccd4 }));
  }

  // Clone a template. Clones share geometry & materials with the template.
  instantiate(name) {
    const t = this.templates[name];
    const c = t.clone(true);
    c.visible = true;
    if (this.shadows) {
      c.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    }
    return c;
  }

  // Recolor a train clone's body slot to a random variant.
  recolorTrain(trainRoot) {
    const m = this.trainBodyMats[(Math.random() * this.trainBodyMats.length) | 0];
    trainRoot.traverse((o) => {
      if (o.isMesh && o.material && o.material.name === 'trainBody') {
        o.material = m;
      }
    });
  }

  // Find a named node inside a clone (joint lookup for procedural animation).
  joint(root, name) {
    let found = null;
    root.traverse((o) => { if (!found && o.name === name) found = o; });
    return found;
  }
}