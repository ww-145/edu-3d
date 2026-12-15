import request from './request';

// 模型相关接口
export function getModels(params) {
  return request.get('/models', { params });
}

export function getModelById(id) {
  return request.get(`/models/${id}`);
}

export function createModel(data) {
  // multipart 中同时提交模型文件与对应的讲义。
  return request.post('/models', data, { timeout: 60000 });
}

export function auditModel(id, data) {
  return request.post(`/models/${id}/audit`, data);
}

// 上传/切换模型文件（multipart，字段名 file）
export function uploadModelFile(id, formData) {
  return request.post(`/models/${id}/upload`, formData, { timeout: 60000 });
}
