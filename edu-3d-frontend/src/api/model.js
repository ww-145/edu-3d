import request from './request';

// 模型相关接口
export function getModels(params) {
  return request.get('/models', { params });
}

export function getModelById(id) {
  return request.get(`/models/${id}`);
}

export function createModel(data) {
  // 支持 JSON 与 FormData（带3D模型文件上传），上传场景放宽超时到 60 秒
  return request.post('/models', data, { timeout: 60000 });
}

export function auditModel(id, data) {
  return request.post(`/models/${id}/audit`, data);
}

// 上传/切换模型文件（multipart，字段名 file）
export function uploadModelFile(id, formData) {
  return request.post(`/models/${id}/upload`, formData, { timeout: 60000 });
}
