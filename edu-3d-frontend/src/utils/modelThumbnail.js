import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addModelLighting, disposeObjects } from './modelRendering';

const width = 640;
const height = 360;
const maxCached = 24;
const cache = new Map();
const loader = new GLTFLoader();
let renderer;
let queue = Promise.resolve();

function getRenderer() {
  if (renderer) return renderer;
  const current = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  current.setSize(width, height, false);
  current.setClearColor(0x000000, 0);
  current.domElement.addEventListener('webglcontextlost', () => {
    current.dispose();
    if (renderer === current) renderer = null;
  }, { once: true });
  renderer = current;
  return renderer;
}

async function renderThumbnail(modelPath, signal) {
  signal.throwIfAborted();
  getRenderer();
  const url = new URL(modelPath, window.location.origin);
  const deadline = AbortSignal.timeout(25000);
  const response = await fetch(url, { signal: AbortSignal.any([signal, deadline]), cache: 'no-store' });
  if (!response.ok) throw new Error(`Model download failed: ${response.status}`);
  const content = await response.arrayBuffer();
  signal.throwIfAborted();
  const gltf = await loader.parseAsync(content, new URL('.', url).href);
  const model = gltf.scene;
  const roots = [model, ...gltf.scenes];
  try {
    signal.throwIfAborted();
    const bounds = new THREE.Box3().setFromObject(model);
    if (bounds.isEmpty()) throw new Error('Empty model');
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const scene = new THREE.Scene();
    addModelLighting(scene);
    scene.add(model);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.01, 1000);
    const radius = Math.max(sphere.radius, 0.0001);
    const distance = 1.18 * radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(1.65, 1.2, 2.1).setLength(distance).add(sphere.center);
    camera.near = radius * 0.01;
    camera.far = distance + radius * 5;
    camera.lookAt(sphere.center);
    camera.updateProjectionMatrix();

    const thumbnailRenderer = getRenderer();
    thumbnailRenderer.render(scene, camera);
    return thumbnailRenderer.domElement.toDataURL('image/webp', 0.86);
  } finally {
    disposeObjects(roots);
  }
}

export function getModelThumbnail(path, revision, signal) {
  const key = JSON.stringify([path, revision]);
  const result = queue.then(async () => {
    signal.throwIfAborted();
    if (cache.has(key)) return cache.get(key);
    const thumbnail = await renderThumbnail(path, signal);
    cache.set(key, thumbnail);
    if (cache.size > maxCached) cache.delete(cache.keys().next().value);
    return thumbnail;
  });
  queue = result.catch(() => {});
  return result;
}
