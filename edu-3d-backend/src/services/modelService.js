// 业务逻辑层：模型核心业务规则（状态初始化、权限校验、参数规整）
const fs = require('fs');
const path = require('path');
const modelModel = require('../models/modelModel');
const annotationModel = require('../models/annotationModel');
const { randomUUID } = require('crypto');

// 开发阶段模型文件存储目录（与 generateService 一致，由 /models 静态服务对外提供）
const STORAGE_DIR = path.join(__dirname, '..', '..', 'storage', 'models');

function ensureStorage() {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
}

// 生成模型 ID
function genModelId() {
  return `m_${Date.now().toString(36)}${randomUUID().slice(0, 4)}`;
}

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

// 详情查询：返回模型 + 标注列表
async function getModelById(modelId, viewer) {
  const model = await modelModel.findById(modelId, viewer);
  if (!model) return null;
  const annotations = await annotationModel.findByModelId(modelId);
  return { ...model, annotations };
}

// 创建模型：默认待审核；上传了3D文件时保存到本地并通过静态服务展示，
// 未上传时模型文件路径为空，详情页展示占位示意模型
async function createModel({ userId, name, subject, grade, promptText, file }) {
  const modelId = genModelId();
  let modelPath = null;

  if (file) {
    ensureStorage();
    const ext = path.extname(file.originalname || '').toLowerCase() || '.glb';
    const filename = `${modelId}${ext}`;
    fs.writeFileSync(path.join(STORAGE_DIR, filename), file.buffer);
    modelPath = `/models/${filename}`;
  }

  return modelModel.create({
    modelId,
    userId,
    name,
    subject,
    grade: grade || null,
    promptText: promptText || null,
    modelPath,
  });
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
  const ext = path.extname(file.originalname || '').toLowerCase() || '.glb';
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

module.exports = { getModelList, getModelById, createModel, updateModelFile, auditModel };
