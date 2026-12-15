// 控制层：文字生成3D模型接口（参数校验已由中间件完成，此处调用业务层）
const generateService = require('../services/generateService');
const modelModel = require('../models/modelModel');

// 创建生成任务
async function createTextTo3d(req, res, next) {
  try {
    const userId = req.user.user_id;
    const { prompt, subject, grade } = req.body;
    const result = await generateService.createTask({ userId, prompt, subject, grade, lectureFile: req.files?.lecture?.[0] });
    res.status(202).json({ code: 0, message: '生成任务已创建', data: result });
  } catch (err) {
    next(err);
  }
}

// 创建图片生成任务
async function createImageTo3d(req, res, next) {
  try {
    const userId = req.user.user_id;
    const { prompt, subject, grade } = req.body;
    const result = await generateService.createImageTask({
      userId,
      file: req.file,
      lectureFile: req.files?.lecture?.[0],
      subject,
      grade,
      prompt,
    });
    res.status(202).json({ code: 0, message: '生成任务已创建', data: result });
  } catch (err) {
    next(err);
  }
}

// 查询生成任务状态
async function getTask(req, res, next) {
  try {
    const model = await modelModel.findByTaskId(req.params.taskId);
    if (!model || model.user_id !== req.user.user_id) {
      return res.status(404).json({ code: 404, message: '生成任务不存在' });
    }
    const result = await generateService.pollTask(req.params.taskId);
    res.json({ code: 0, message: 'success', data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = { createTextTo3d, createImageTo3d, getTask };
