import request from './request';

// 课后答疑接口（实验5：LLM + RAG 问答）

// 提问：后端检索知识库并调用 DeepSeek 回答（耗时可能较长）
export function askQuestion(question) {
  return request.post('/qa/ask', { question }, { timeout: 35000 });
}
