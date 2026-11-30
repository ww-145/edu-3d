<template>
  <div class="model-viewer">
    <div ref="container" class="viewer-canvas"></div>
    <div v-if="loading" class="viewer-overlay">
      <span role="status">模型加载中…</span>
    </div>
    <div v-if="fallback" class="viewer-tip">
      {{ fallback }}
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const props = defineProps({
  modelPath: { type: String, default: '' },
  subject: { type: String, default: 'biology' },
  annotations: { type: Array, default: () => [] },
});

const emit = defineEmits(['annotation-click']);

const container = ref(null);
const loading = ref(true);
const fallback = ref('');

let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let raycaster = null;
const pointer = new THREE.Vector2();
const loader = new GLTFLoader();
let annotationMeshes = [];
let annotationGroup = null;
let modelRoots = [];
let resizeObserver = null;
let loadVersion = 0;
let frameId = null;

const SUBJECT_COLORS = {
  math: 0x5b6cff,
  physics: 0x67c23a,
  biology: 0x67c23a,
  chemistry: 0xe6a23c,
  geography: 0x5b6cff,
};

function disposeObjects(roots) {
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

function clearAnnotations() {
  if (annotationGroup) disposeObjects([annotationGroup]);
  annotationGroup = null;
  annotationMeshes = [];
}

function updateAnnotations() {
  if (!renderer || loading.value) return;
  clearAnnotations();
  if (props.annotations.length) {
    annotationGroup = new THREE.Group();
    const geometry = new THREE.SphereGeometry(0.09, 16, 16);
    const material = new THREE.MeshStandardMaterial({ color: 0xf56c6c, emissive: 0x330000 });
    for (const anno of props.annotations) {
      const pos = anno.position || { x: 0, y: 0, z: 0 };
      const marker = new THREE.Mesh(geometry, material);
      marker.position.set(pos.x, pos.y, pos.z);
      marker.userData = { annotation: anno };
      annotationGroup.add(marker);
      annotationMeshes.push(marker);
    }
    scene.add(annotationGroup);
  }
  requestRender();
}

function showFallback(message) {
  const color = SUBJECT_COLORS[props.subject] || 0x5b6cff;
  const geo = new THREE.SphereGeometry(2, 32, 32);
  const mat = new THREE.MeshStandardMaterial({
    color,
    transparent: true,
    opacity: 0.35,
    roughness: 0.6,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color: 0x909399 })
  );
  modelRoots = [mesh, wire];
  scene.add(mesh, wire);
  frameModel(4);
  fallback.value = message;
  loading.value = false;
  updateAnnotations();
}

function frameModel(size) {
  // 清除上一个模型留下的阻尼增量。
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  controls.target.set(0, 0, 0);
  const distance = size / Math.min(camera.aspect, 1);
  camera.position.set(distance * 1.5, distance * 1.2, distance * 1.8);
  camera.near = size / 100;
  camera.far = Math.max(size * 100, distance * 10);
  camera.updateProjectionMatrix();
  controls.update();
}

function loadModel() {
  if (!renderer) return;
  const version = ++loadVersion;
  clearAnnotations();
  disposeObjects(modelRoots);
  modelRoots = [];
  loading.value = true;
  fallback.value = '';
  requestRender();

  if (!props.modelPath) {
    showFallback('尚未上传模型文件，当前显示示意模型');
    return;
  }

  loader.load(
    props.modelPath,
    (gltf) => {
      const model = gltf.scene;
      const roots = [model, ...gltf.scenes];
      if (version !== loadVersion) {
        disposeObjects(roots);
        return;
      }
      modelRoots = roots;
      // 居中并自动调整相机视野
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      model.position.sub(center);
      frameModel(Math.max(size.x, size.y, size.z) || 1);
      scene.add(model);
      loading.value = false;
      updateAnnotations();
    },
    undefined,
    () => {
      if (version !== loadVersion) return;
      showFallback('模型文件加载失败，当前显示示意模型');
    }
  );
}

function onResize() {
  if (!container.value || !renderer) return;
  const w = container.value.clientWidth;
  const h = container.value.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  requestRender();
}

function onPointerDown(event) {
  if (!container.value || !raycaster) return;
  const rect = container.value.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(annotationMeshes, false);
  if (hits.length) {
    emit('annotation-click', hits[0].object.userData.annotation);
  }
}

function requestRender() {
  if (!renderer || frameId !== null) return;
  frameId = requestAnimationFrame(() => {
    frameId = null;
    controls.update();
    renderer.render(scene, camera);
  });
}

onMounted(() => {
  if (!container.value) return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf5f7fa);

  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  camera.position.set(4, 3, 5);

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    loading.value = false;
    fallback.value = '当前设备无法打开 3D 预览';
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.value.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(0, 0, 0);
  controls.addEventListener('change', requestRender);

  // 环境光 + 主方向光 + 半球补光 + 背面补光，避免暗部死黑
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1);
  dirLight.position.set(5, 8, 5);
  scene.add(dirLight);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a93b8, 0.5));
  const backLight = new THREE.DirectionalLight(0xffffff, 0.35);
  backLight.position.set(-5, 2, -5);
  scene.add(backLight);

  raycaster = new THREE.Raycaster();
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  resizeObserver = new ResizeObserver(onResize);
  resizeObserver.observe(container.value);

  onResize();
  loadModel();
});

watch(() => props.modelPath, loadModel);
watch(() => props.subject, () => {
  if (modelRoots.length && fallback.value && modelRoots[0].isMesh) {
    modelRoots[0].material.color.setHex(SUBJECT_COLORS[props.subject] || 0x5b6cff);
    requestRender();
  }
});
watch(() => props.annotations, updateAnnotations);

onUnmounted(() => {
  loadVersion++;
  if (frameId !== null) cancelAnimationFrame(frameId);
  resizeObserver?.disconnect();
  if (renderer) {
    renderer.domElement.removeEventListener('pointerdown', onPointerDown);
    controls.removeEventListener('change', requestRender);
    controls.dispose();
    clearAnnotations();
    disposeObjects(modelRoots);
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
    renderer = null;
  }
});
</script>

<style scoped>
.model-viewer {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 320px;
  background: #f5f7fa;
  border-radius: 8px;
  overflow: hidden;
}

.viewer-canvas {
  width: 100%;
  height: 100%;
  min-height: 320px;
}

.viewer-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #909399;
  background: rgba(245, 247, 250, 0.7);
}

.viewer-tip {
  position: absolute;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.6);
  color: #fff;
  padding: 4px 12px;
  border-radius: 12px;
  font-size: 12px;
}
</style>
