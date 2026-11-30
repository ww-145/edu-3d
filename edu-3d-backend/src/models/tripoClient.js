// 数据访问层：Tripo 3D 生成 API 网关封装（创建任务、查询任务、下载模型文件）
const config = require('../config');

const BASE_URL = config.tripo.baseUrl;

function requireApiKey() {
  const apiKey = config.tripo.apiKey;
  if (!apiKey) {
    const err = new Error('未配置 TRIPO_API_KEY，请在 edu-3d-backend/.env 中填写');
    err.status = 500;
    throw err;
  }
  return apiKey;
}

// 创建文字生成3D模型任务（异步，返回 task_id）
async function createTextToModelTask({ prompt, model = 'v3.1-20260211', texture = true, pbr = true }) {
  const apiKey = requireApiKey();
  const res = await fetch(`${BASE_URL}/generation/text-to-model`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ prompt, model, texture, pbr }),
  });
  const json = await res.json();
  if (!res.ok || json.code !== 0) {
    const err = new Error(json.message || `Tripo API 创建任务失败 (HTTP ${res.status})`);
    err.status = 502;
    throw err;
  }
  return json.data.task_id;
}

// 创建图片生成3D模型任务（multipart 上传图片，异步，返回 task_id）
async function createImageToModelTask({ imageBuffer, filename, model = 'v3.1-20260211', texture = true, pbr = true }) {
  const apiKey = requireApiKey();
  const form = new FormData();
  form.append('file', new Blob([imageBuffer]), filename);
  form.append('model', model);
  form.append('texture', String(texture));
  form.append('pbr', String(pbr));

  const res = await fetch(`${BASE_URL}/generation/image-to-model`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  const json = await res.json();
  if (!res.ok || json.code !== 0) {
    const err = new Error(json.message || `Tripo API 图片生成任务创建失败 (HTTP ${res.status})`);
    err.status = 502;
    throw err;
  }
  return json.data.task_id;
}

// 查询任务状态：queued / running / success / failed / cancelled
async function getTask(taskId) {
  const apiKey = requireApiKey();
  const res = await fetch(`${BASE_URL}/tasks/${taskId}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const json = await res.json();
  if (!res.ok || json.code !== 0) {
    const err = new Error(json.message || `Tripo API 查询任务失败 (HTTP ${res.status})`);
    err.status = 502;
    throw err;
  }
  return json.data;
}

// 下载模型文件（GLB 二进制）
async function downloadModel(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`模型文件下载失败 (HTTP ${res.status})`);
  }
  return Buffer.from(await res.arrayBuffer());
}

module.exports = { createTextToModelTask, createImageToModelTask, getTask, downloadModel };
