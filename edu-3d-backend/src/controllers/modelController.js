// 控制层：模型相关接口（参数校验 + 调用业务层 + 封装响应）
const modelService = require('../services/modelService');
const { SUBJECTS } = require('../models/modelModel');

function lectureMetadata(lectures) {
  const primary = lectures[0];
  return {
    lecture: primary ? { title: primary.title, filename: primary.filename } : null,
    lectures: lectures.map(({ id, title, filename }) => ({ id, title, filename })),
  };
}

// 获取模型列表
async function getModels(req, res, next) {
  try {
    const { subject, keyword, page, pageSize } = req.query;

    // 学科筛选：非空时做枚举白名单校验
    if (subject && !SUBJECTS.includes(subject)) {
      return res.status(400).json({
        code: 400,
        message: `学科参数无效，可选值：${SUBJECTS.join(', ')}`,
      });
    }

    const pageNum = parseInt(page, 10) || 1;
    const size = parseInt(pageSize, 10) || 10;

    const result = await modelService.getModelList({
      subject,
      keyword,
      page: pageNum,
      pageSize: size,
      viewer: req.user,
    });

    res.json({ code: 0, message: 'success', data: result });
  } catch (err) {
    next(err);
  }
}

// 获取模型详情（含标注列表）
async function getModelById(req, res, next) {
  try {
    const model = await modelService.getModelById(req.params.id, req.user);
    if (!model) {
      return res.status(404).json({ code: 404, message: '模型不存在或无权限操作' });
    }
    const { lectures, task_id: taskId, ...details } = model;
    const ownsTask = req.user.role === 'teacher' && req.user.user_id === model.user_id;
    res.json({ code: 0, message: 'success', data: {
      ...details,
      ...(ownsTask && { task_id: taskId }),
      ...lectureMetadata(lectures),
    } });
  } catch (err) {
    next(err);
  }
}

async function changeLectures(req, res, next) {
  const { id: modelId, lectureId } = req.params;
  const remove = req.method === 'DELETE';
  try {
    const lectures = await modelService.changeLectures({
      modelId, lectureId, userId: req.user.user_id, file: req.files?.lecture?.[0], remove,
    });
    res.status(lectureId ? 200 : 201).json({ code: 0, message: '讲义已更新', data: lectureMetadata(lectures) });
  } catch (err) {
    next(err);
  }
}

async function addAnnotation(req, res, next) {
  const { name, description } = req.body || {};
  const title = typeof name === 'string' ? name.trim() : '';
  const text = typeof description === 'string' ? description.trim() : '';
  if (!title || title.length > 50 || !text || text.length > 1600) {
    return res.status(400).json({ code: 400, message: '部位名称和讲解必填，分别最多输入 50 和 1600 个字符' });
  }
  try {
    const data = await modelService.addAnnotation(req.params.id, req.user.user_id, {
      name: title, description: text,
    });
    res.status(201).json({ code: 0, message: '标注已添加', data });
  } catch (err) {
    next(err);
  }
}

async function deleteAnnotation(req, res, next) {
  try {
    await modelService.deleteAnnotation(req.params.id, req.user.user_id, req.params.annotationId);
    res.json({ code: 0, message: '标注已删除' });
  } catch (err) {
    next(err);
  }
}

// 创建模型
async function createModel(req, res, next) {
  try {
    const userId = req.user.user_id;
    const { name, subject, grade, prompt_text } = req.body;

    const model = await modelService.createModel({
      userId,
      name,
      subject,
      grade,
      promptText: prompt_text,
      file: req.files?.file?.[0],
      lectureFile: req.files?.lecture?.[0],
    });

    res.status(201).json({
      code: 0,
      message: '创建成功',
      data: { model_id: model.model_id, audit_status: model.audit_status },
    });
  } catch (err) {
    next(err);
  }
}

// 上传/切换模型文件
async function uploadModelFile(req, res, next) {
  try {
    const userId = req.user.user_id;
    const model = await modelService.updateModelFile({
      modelId: req.params.id,
      userId,
      file: req.file,
    });

    res.json({
      code: 0,
      message: '模型文件已更新',
      data: {
        model_id: model.model_id,
        model_path: model.model_path,
        updated_at: model.updated_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

// 审核模型（批准/拒绝）
async function auditModel(req, res, next) {
  try {
    const userId = req.user.user_id;
    const { action, rejectReason } = req.body;

    const model = await modelService.auditModel({
      modelId: req.params.id,
      userId,
      action,
      rejectReason,
    });

    res.json({
      code: 0,
      message: '审核成功',
      data: {
        model_id: model.model_id,
        audit_status: model.audit_status,
        updated_at: model.updated_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getModels, getModelById, changeLectures, addAnnotation, deleteAnnotation, createModel, uploadModelFile, auditModel };
