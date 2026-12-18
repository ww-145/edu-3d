<template>
  <article class="model-card" :class="`tone-${model.subject}`">
    <RouterLink class="model-link" :to="{ name: 'model-detail', params: { id: model.model_id } }">
      <div ref="previewArea" class="model-thumb">
        <img v-if="thumbnail" class="thumbnail-image" :src="thumbnail" :alt="`${model.name}的模型缩略图`" />
        <div v-else class="thumbnail-empty">
          <span class="shape-outline" aria-hidden="true"></span>
          <span>{{ thumbnailStatus }}</span>
        </div>
      </div>
      <div class="model-body">
        <div class="model-meta">
          <span class="subject-tag">{{ subjectLabel(model.subject) }}</span>
          <span v-if="model.grade" class="grade-tag">{{ model.grade }}</span>
        </div>
        <h3 class="model-name">{{ model.name }}</h3>
        <div class="model-footer">
          <span class="model-status" :class="`status-${auditInfo(model.audit_status).type}`">
            {{ auditInfo(model.audit_status).label }}
          </span>
          <span class="detail-label">详情 <span aria-hidden="true">↗</span></span>
        </div>
      </div>
    </RouterLink>
  </article>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { getModelById } from '../api/model';
import { subjectLabel, auditInfo } from '../utils/constants';

const props = defineProps({
  model: { type: Object, required: true },
});

const previewArea = ref(null);
const canLoad = ref(false);
const thumbnail = ref('');
const thumbnailStatus = ref('正在准备缩略图…');
let observer;

onMounted(() => {
  if (!('IntersectionObserver' in window)) {
    canLoad.value = true;
    return;
  }
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      canLoad.value = true;
      observer.disconnect();
    }
  }, { rootMargin: '160px' });
  observer.observe(previewArea.value);
});

onUnmounted(() => observer?.disconnect());

watch(() => [canLoad.value, props.model.model_id, props.model.model_path, props.model.updated_at],
  async ([visible, id, path, revision], previous, onCleanup) => {
    if (!visible) return;
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => controller.abort());
    thumbnail.value = '';
    thumbnailStatus.value = '正在准备缩略图…';
    try {
      // Earlier list responses omit the file field. Read it using the model's existing permissions.
      if (path === undefined) {
        const { data } = await getModelById(id, { signal, silent: true });
        path = data.model_path;
        revision = data.updated_at;
      }
      if (signal.aborted) return;
      if (!path) {
        thumbnailStatus.value = '暂无模型文件';
        return;
      }
      const { getModelThumbnail } = await import('../utils/modelThumbnail');
      const image = await getModelThumbnail(path, revision, signal);
      if (!signal.aborted) thumbnail.value = image;
    } catch {
      if (!signal.aborted) thumbnailStatus.value = '缩略图暂不可用';
    }
  }
);
</script>

<style scoped>
.model-card {
  --card-paper: #cfe5f6;
  --card-preview: #eaf4fb;
  --card-ink: #294d94;
  --card-tape: #86bddc;
  position: relative;
  display: grid;
  min-width: 0;
  min-height: 165px;
  width: 100%;
  max-width: 340px;
  aspect-ratio: 1.29;
  border-radius: 8px 11px 9px 7px;
  background: linear-gradient(145deg, var(--card-preview) -10%, var(--card-paper) 65%);
  border: 1px solid #29364916;
  box-shadow: inset 0 1px 0 #ffffffa0, 0 3px 0 #26354b12, 1px 8px 14px #26354b22;
  transition: transform .18s ease, box-shadow .18s ease;
}
.model-card::before {
  content: '';
  position: absolute;
  z-index: 1;
  top: -8px;
  left: calc(50% - 27px);
  width: 54px;
  height: 17px;
  background: repeating-linear-gradient(126deg, var(--card-tape) 0 7px, var(--card-preview) 7px 14px);
  clip-path: polygon(0 5%, 100% 0, 94% 48%, 100% 93%, 0 100%, 5% 54%);
  transform: rotate(-6deg);
  opacity: .91;
  pointer-events: none;
}
.model-card:nth-child(even)::before { transform: rotate(5deg); }
.tone-physics { --card-paper: #f6e2cb; --card-preview: #fff4e9; --card-ink: #794628; --card-tape: #ebb481; }
.tone-biology { --card-paper: #d0e9d7; --card-preview: #eef8ef; --card-ink: #275e3a; --card-tape: #96caab; }
.tone-chemistry { --card-paper: #e9dcf3; --card-preview: #f8f0fa; --card-ink: #664282; --card-tape: #c3addc; }
.tone-geography { --card-paper: #cce9e5; --card-preview: #edfaf6; --card-ink: #215d5a; --card-tape: #8ccbbb; }
.model-card:hover, .model-card:focus-within { transform: translateY(-3px); box-shadow: 0 9px 18px #22324733; }

.model-link {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-height: 0;
  padding: 12px 11px 9px;
  color: var(--edu-ink);
  text-decoration: none;
  border-radius: inherit;
}

.model-thumb {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 0;
  overflow: hidden;
  background-color: var(--card-preview);
  background-image: radial-gradient(circle, #22324713 1px, transparent 1px);
  background-size: 15px 15px;
  border: 1px solid #29364916;
  border-radius: 8px;
}
.thumbnail-image { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; transform: scale(1.12); }
.thumbnail-empty { display: grid; justify-items: center; gap: 6px; color: var(--card-ink); font-size: 12px; }
.shape-outline { width: 22px; height: 22px; border: 1px solid currentColor; border-radius: 4px; transform: rotate(30deg) skew(-8deg); opacity: .65; }

.model-body { display: grid; align-content: start; padding: 7px 3px 1px; }
.model-meta { display: flex; align-items: center; gap: 8px; min-height: 23px; font-size: 12px; }
.subject-tag { padding: 3px 7px; border: 1px solid #2936491a; border-radius: 5px; color: var(--card-ink); background: var(--card-preview); font-weight: 650; line-height: 1.2; }
.grade-tag { color: var(--edu-muted); }
.model-name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin-block: 3px 5px; color: var(--edu-ink); font-size: 17px; font-weight: 750; line-height: 1.28; overflow-wrap: anywhere; }
.model-footer { display: flex; align-items: center; gap: 8px; justify-content: space-between; font-size: 12px; }
.model-status { display: inline-flex; align-items: center; gap: 5px; color: var(--edu-muted); }
.model-status::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.status-success { color: #1d6a43; }
.status-warning { color: #8a5618; }
.status-danger { color: #983d45; }
.detail-label { color: var(--card-ink); font-weight: 650; white-space: nowrap; }
.detail-label span { display: inline-grid; place-items: center; margin-left: 3px; width: 23px; height: 23px; border-radius: 50%; background: var(--card-preview); }
.model-link:hover .detail-label { text-decoration: underline; }

@media (prefers-reduced-motion: reduce) {
  .model-card { transition: none; }
  .model-card:hover, .model-card:focus-within { transform: none; }
}
</style>
