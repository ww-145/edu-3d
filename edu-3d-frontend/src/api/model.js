import request from './request';

const annotationOptions = {
  missingRouteMessage: '当前后端未加载标注接口，请在 edu-3d-github/edu-3d-backend 中重启服务后重试。',
};

// 模型相关接口
export function getModels(params, options) {
  return request.get('/models', { ...options, params });
}

export function getModelById(id, options) {
  return request.get(`/models/${id}`, options);
}

export function addModelAnnotation(id, data) {
  return request.post(`/models/${id}/annotations`, data, annotationOptions);
}

export function deleteModelAnnotation(id, annotationId) {
  return request.delete(`/models/${id}/annotations/${annotationId}`, annotationOptions);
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
