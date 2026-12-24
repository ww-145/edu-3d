// 业务逻辑层：模型核心业务规则（状态初始化、权限校验、参数规整）
const fs = require('fs');
const path = require('path');
const modelModel = require('../models/modelModel');
const annotationModel = require('../models/annotationModel');
const { randomUUID } = require('crypto');
const { parseModelLecture } = require('./courseDocuments');
const { validateModelAsset } = require('./modelAsset');
const { STORAGE_DIR, ensureStorage, genModelId } = require('./modelStorage');

// 列表查询：规整分页参数（page 至少 1，pageSize 上限 100）
async function getModelList({ subject, keyword, page, pageSize, viewer }) {
  const pageNum = Math.max(1, page);
  const size = Math.min(100, Math.max(1, pageSize));
  const result = await modelModel.queryList({
    subject,
    keyword,
    page: pageNum,
    pageSize: size,
    viewer,
  });
  return { ...result, page: pageNum, pageSize: size };
}

function readLectures(value) {
  const lecture = typeof value === 'string' ? JSON.parse(value) : value;
  if (Array.isArray(lecture)) return lecture;
  // 兼容只保存了一份讲义的模型，首次修改时写入讲义列表。
  return lecture ? [{ ...lecture, id: 'original' }] : [];
}

// 详情查询：返回模型、讲义和标注
async function getModelById(modelId, viewer) {
  const model = await modelModel.findById(modelId, viewer);
  if (!model) return null;
  const annotations = await annotationModel.findByModelId(modelId);
  const { lecture, ...details } = model;
  return { ...details, lectures: readLectures(lecture), annotations };
}

function changeLectures({ modelId, userId, lectureId, file, remove = false }) {
  const uploaded = remove ? null : parseModelLecture(file);
  return modelModel.updateLectures(modelId, (model) => {
    if (!model) throw Object.assign(new Error('模型不存在'), { status: 404 });
    if (model.user_id !== userId) {
      throw Object.assign(new Error('仅模型创建者可以管理讲义'), { status: 403 });
    }
    const lectures = readLectures(model.lecture);
    if (!lectureId) return [...lectures, { ...uploaded, id: randomUUID() }];

    const index = lectures.findIndex(({ id }) => id === lectureId);
    if (index === -1) throw Object.assign(new Error('当前模型没有这份讲义'), { status: 404 });
    if (remove && lectures.length === 1) {
      throw Object.assign(new Error('模型至少需要保留一份讲义。可以先补充讲义，或直接替换这一份。'), { status: 409 });
    }
    return remove
      ? lectures.filter(({ id }) => id !== lectureId)
      : lectures.map((lecture, i) => i === index ? { ...uploaded, id: lectureId } : lecture);
  });
}

async function getOwnedModel(modelId, userId) {
  const model = await modelModel.findById(modelId);
  if (!model) throw Object.assign(new Error('模型不存在'), { status: 404 });
  if (model.user_id !== userId) throw Object.assign(new Error('仅模型创建者可以管理标注'), { status: 403 });
  return model;
}

async function addAnnotation(modelId, userId, { name, description }) {
  const model = await getOwnedModel(modelId, userId);
  const annotation = { anno_id: randomUUID().replaceAll('-', ''), model_id: model.model_id, name, position: null, description };
  await annotationModel.create(annotation);
  return annotation;
}

async function deleteAnnotation(modelId, userId, annotationId) {
  await getOwnedModel(modelId, userId);
  if (!await annotationModel.remove(modelId, annotationId)) {
    throw Object.assign(new Error('当前模型没有此标注'), { status: 404 });
  }
}

async function createModel({ userId, name, subject, grade, promptText, file, lectureFile }) {
  const ext = validateModelAsset(file);
  const lecture = parseModelLecture(lectureFile);
  const modelId = genModelId();
  const filename = `${modelId}${ext}`;
  ensureStorage();
  const target = path.join(STORAGE_DIR, filename);
  await fs.promises.writeFile(target, file.buffer, { flag: 'wx' });
  try {
    return await modelModel.create({
      modelId, userId, name, subject, grade: grade || null, promptText: promptText || null,
      modelPath: `/models/${filename}`, lecture,
    });
  } catch (error) {
    await fs.promises.unlink(target).catch(() => {});
    throw error;
  }
}

// 上传/切换模型文件：仅创建者本人可操作；写入新文件后清理同模型的旧文件
async function updateModelFile({ modelId, userId, file }) {
  if (!file) {
    const err = new Error('请选择要上传的模型文件');
    err.status = 400;
    throw err;
  }
  const model = await modelModel.findById(modelId);
  if (!model) {
    const err = new Error('模型不存在');
    err.status = 404;
    throw err;
  }
  if (model.user_id !== userId) {
    const err = new Error('无权限操作此模型');
    err.status = 403;
    throw err;
  }

  ensureStorage();
  const ext = validateModelAsset(file);
  const filename = `${modelId}${ext}`;
  fs.writeFileSync(path.join(STORAGE_DIR, filename), file.buffer);

  // 清理旧文件：旧路径来自本地存储且文件名与新文件不同时删除
  const oldPath = model.model_path;
  const oldName = oldPath ? path.basename(oldPath) : '';
  if (oldPath && oldPath.startsWith('/models/') && oldName && oldName !== filename) {
    const oldAbs = path.join(STORAGE_DIR, oldName);
    if (fs.existsSync(oldAbs)) fs.unlinkSync(oldAbs);
  }

  return modelModel.updateModelPath(modelId, `/models/${filename}`);
}

// 审核模型：仅允许创建者本人操作
async function auditModel({ modelId, userId, action, rejectReason }) {
  const model = await modelModel.findById(modelId);
  if (!model) {
    const err = new Error('模型不存在');
    err.status = 404;
    throw err;
  }
  if (model.user_id !== userId) {
    const err = new Error('无权限操作此模型');
    err.status = 403;
    throw err;
  }
  if (action === 'approve') {
    if (!model.model_path || !fs.existsSync(path.join(STORAGE_DIR, path.basename(model.model_path)))) {
      throw Object.assign(new Error('模型文件就绪后才能批准发布'), { status: 400 });
    }
    return modelModel.updateAuditStatus(modelId, 'approved', null);
  }
  // reject：拒绝原因必填
  if (!rejectReason || !rejectReason.trim()) {
    const err = new Error('拒绝时必须填写拒绝原因');
    err.status = 400;
    throw err;
  }
  return modelModel.updateAuditStatus(modelId, 'rejected', rejectReason.trim());
}

module.exports = { getModelList, getModelById, changeLectures, addAnnotation, deleteAnnotation, createModel, updateModelFile, auditModel };
