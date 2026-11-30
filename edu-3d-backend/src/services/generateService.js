// 业务逻辑层：文字生成3D模型（调用 Tripo 创建任务、轮询状态、下载文件、保存元数据）
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const tripoClient = require('../models/tripoClient');
const modelModel = require('../models/modelModel');

// 开发阶段模型文件存储目录（替代 OSS）
const STORAGE_DIR = path.join(__dirname, '..', '..', 'storage', 'models');

function ensureStorage() {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
}

function genModelId() {
  return `m_${Date.now().toString(36)}${randomUUID().slice(0, 4)}`;
}

// 创建生成任务：调用 Tripo 并落一条待生成的模型记录
async function createTask({ userId, prompt, subject, grade }) {
  const taskId = await tripoClient.createTextToModelTask({ prompt });

  const modelId = genModelId();
  const name = prompt.length > 100 ? prompt.slice(0, 100) : prompt;

  await modelModel.createWithTask({
    modelId,
    userId,
    name,
    subject,
    grade: grade || null,
    promptText: prompt,
    taskId,
  });

  return { task_id: taskId, model_id: modelId };
}

// 创建图片生成任务：上传图片到 Tripo，描述选填（用于模型命名与展示）
async function createImageTask({ userId, file, subject, grade, prompt }) {
  const safeName = (file.originalname || 'image').replace(/\.[^.]+$/, '').slice(0, 60);
  const image = await tripoClient.createImageToModelTask({
    imageBuffer: file.buffer,
    filename: file.originalname || 'image.jpg',
  });

  const modelId = genModelId();
  const name = prompt && prompt.trim()
    ? (prompt.trim().slice(0, 100))
    : `图片生成-${safeName || '模型'}`;

  await modelModel.createWithTask({
    modelId,
    userId,
    name,
    subject,
    grade: grade || null,
    promptText: prompt && prompt.trim() ? prompt.trim() : `${file.originalname || '上传图片'} 转换生成`,
    taskId: image,
  });

  return { task_id: image, model_id: modelId };
}

// 轮询任务：成功后下载模型文件并更新 model_path（幂等）
async function pollTask(taskId) {
  const task = await tripoClient.getTask(taskId);

  if (task.status === 'success') {
    const model = await modelModel.findByTaskId(taskId);

    if (model && !model.model_path) {
      ensureStorage();
      const modelUrl = task.output.model_url;
      const ext = path.extname(new URL(modelUrl).pathname) || '.glb';
      const filename = `${model.model_id}${ext}`;
      const buf = await tripoClient.downloadModel(modelUrl);
      fs.writeFileSync(path.join(STORAGE_DIR, filename), buf);
      const modelPath = `/models/${filename}`;
      await modelModel.updateModelPathByTaskId(taskId, modelPath);
      return {
        status: 'success',
        progress: 100,
        model_id: model.model_id,
        model_url: modelPath,
      };
    }

    if (model) {
      return {
        status: 'success',
        progress: 100,
        model_id: model.model_id,
        model_url: model.model_path,
      };
    }
  }

  return {
    status: task.status,
    progress: task.progress || 0,
    error_message: task.error_message || null,
  };
}

module.exports = { createTask, createImageTask, pollTask };
