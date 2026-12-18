import request from './request';

// 生成相关接口

// 文字生成3D模型（创建任务）
export function createTextTo3d(data) {
  return request.post('/generate/text-to-3d', data, { timeout: 60000 });
}

// 图片生成3D模型（multipart 上传图片，创建任务）
export function createImageTo3d(formData) {
  return request.post('/generate/image-to-3d', formData, { timeout: 60000 });
}

// 查询生成任务状态
export function getGenerateTask(taskId, options = {}) {
  return request.get(`/generate/task/${encodeURIComponent(taskId)}`, { timeout: 60000, ...options });
}
