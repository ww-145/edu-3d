const qa = require('../config/qa');
const { chatComplete } = require('./llmClient');
const { localOllamaUrl, postOllama } = require('./ollamaClient');

function localError(code, status) {
  return Object.assign(new Error(code), { code, status });
}

async function chatOllama({ messages, temperature, maxTokens, timeoutMs, signal }) {
  let url;
  try {
    url = localOllamaUrl(qa.ollama.url, '/api/chat');
  } catch {
    throw localError('OLLAMA_CONFIG', 500);
  }
  const model = qa.ollama.model;
  const deadline = AbortSignal.timeout(timeoutMs);
  try {
    const response = await postOllama(url, {
      model, messages, format: 'json', stream: false, think: false,
      options: { temperature, num_predict: maxTokens, num_ctx: 8192 },
    }, signal ? AbortSignal.any([signal, deadline]) : deadline);
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw response.status === 404 ? localError('OLLAMA_MODEL_MISSING', 404)
        : localError('OLLAMA_UPSTREAM', response.status);
    }
    const output = await response.json();
    signal?.throwIfAborted();
    deadline.throwIfAborted();
    const hasUsage = Number.isFinite(output.prompt_eval_count) && Number.isFinite(output.eval_count);
    return {
      model: output.model ?? model,
      content: output.message?.content ?? '',
      finishReason: output.done_reason,
      usage: hasUsage ? { total_tokens: output.prompt_eval_count + output.eval_count } : null,
    };
  } catch (error) {
    signal?.throwIfAborted();
    if (deadline.aborted) throw localError('OLLAMA_TIMEOUT', 504);
    if (error.status) throw error;
    throw localError('OLLAMA_UNREACHABLE', 500);
  }
}

function chatQa(options) {
  if (qa.provider === 'deepseek') return chatComplete(options);
  if (qa.provider === 'ollama') return chatOllama(options);
  throw localError('QA_PROVIDER_CONFIG', 500);
}

function qaErrorMessage(error) {
  if (error.status === 504) return '生成回答超时，请稍后重试。';
  if (error.code === 'OLLAMA_CONFIG') return '本地讲解服务地址无效，请检查 QA_OLLAMA_URL。';
  if (error.code === 'OLLAMA_UNREACHABLE') return '无法连接本机 Ollama，请先启动本地模型服务。';
  if (error.code === 'OLLAMA_MODEL_MISSING') return '本机 Ollama 尚未下载配置的模型，请下载后重试。';
  if (error.code === 'QA_PROVIDER_CONFIG') return '讲解服务配置无效，请检查 QA_PROVIDER。';
  if (error.status === 401) return 'DeepSeek 拒绝认证，请检查后端配置的 API Key。';
  if (error.status === 429) return '模型服务请求过于频繁，请稍后重试。';
  return '模型服务暂时不可用，请稍后重试。';
}

module.exports = { chatQa, qaErrorMessage };
