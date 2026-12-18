import * as THREE from 'three';

export function addModelLighting(scene) {
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const main = new THREE.DirectionalLight(0xffffff, 1);
  main.position.set(5, 8, 5);
  scene.add(main);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a93b8, 0.5));
  const back = new THREE.DirectionalLight(0xffffff, 0.35);
  back.position.set(-5, 2, -5);
  scene.add(back);
}

export function disposeObjects(roots) {
  const resources = new Set();
  const bitmaps = new Set();
  for (const root of new Set(roots)) {
    root.removeFromParent();
    root.traverse((object) => {
      if (object.geometry) resources.add(object.geometry);
      if (object.skeleton) resources.add(object.skeleton);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material || resources.has(material)) continue;
        resources.add(material);
        for (const value of Object.values(material)) {
          if (!value?.isTexture) continue;
          resources.add(value);
          if (typeof ImageBitmap !== 'undefined' && value.image instanceof ImageBitmap) {
            bitmaps.add(value.image);
          }
        }
      }
    });
  }
  for (const resource of resources) resource.dispose();
  for (const bitmap of bitmaps) bitmap.close();
}
