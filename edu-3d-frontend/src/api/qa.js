import request from './request';

// 建模讲解任务与教育模型知识讲解接口。

// 提问：后端检索知识库并调用 DeepSeek 回答（耗时可能较长）
const tasks = '/qa/tasks';

export function startQaTask(question, requestKey, searchWeb = false) {
  return request.post(tasks, { question, requestKey, searchWeb });
}

export function listQaTasks() {
  return request.get(tasks);
}

export function readQaTask(id) {
  return request.get(`${tasks}/${encodeURIComponent(id)}`, { silent: true });
}

export function cancelQaTask(id) {
  return request.post(`${tasks}/${encodeURIComponent(id)}/cancel`);
}

export function approveQaSources(id, sourceIds) {
  return request.post(`${tasks}/${encodeURIComponent(id)}/sources`, { confirm: true, sourceIds });
}

export function saveQaNote(id, note) {
  return request.put(`${tasks}/${encodeURIComponent(id)}/note`, { note });
}

export function deleteQaTask(id) {
  return request.delete(`${tasks}/${encodeURIComponent(id)}`);
}

export function requestExplanation(modelId, data, signal) {
  return request.post(`/models/${encodeURIComponent(modelId)}/explanation`, data, {
    timeout: 60000,
    signal,
  });
}
