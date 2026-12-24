// 数据访问层：DeepSeek 大模型 API 网关封装（实验5 2.1 LLM调用与输出格式）
// 调用方式：HTTP 直调 DeepSeek /chat/completions 接口，
// 与项目既有 tripoClient.js 用 fetch 直调外部 API 的模式保持一致。
const config = require('../config');
const { Agent } = require('undici');

const DEFAULT_MODEL = config.deepseek.model;
const directDispatcher = new Agent();

function requireApiKey() {
  const apiKey = config.deepseek.apiKey;
  if (!apiKey) {
    const err = new Error('未配置 DEEPSEEK_API_KEY，请在 edu-3d-backend/.env 中填写');
    err.status = 500;
    throw err;
  }
  return apiKey;
}

// 单轮对话补全调用
// 参数：messages（ChatML 消息数组）、model、temperature、maxTokens、stream
// 返回：{ content, finishReason, usage, role }，含结构化输出供上层校验
async function chatComplete({
  messages,
  model = DEFAULT_MODEL,
  temperature = 0.7,
  maxTokens = 1024,
  timeoutMs = config.deepseek.timeoutMs,
  thinking,
  signal,
} = {}) {
  const apiKey = requireApiKey();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${config.deepseek.baseUrl}/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      ...(config.deepseek.direct && { dispatcher: directDispatcher }),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
        ...(thinking && { thinking: { type: thinking } }),
      }),
      signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
    });

    signal?.throwIfAborted();
    controller.signal.throwIfAborted();
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      const err = new Error(`DeepSeek API 调用失败 (HTTP ${res.status})`);
      // 保留 401/429 原始语义，其余网关联调失败统一记 502
      err.status = res.status === 401 || res.status === 429 ? res.status : 502;
      err.upstreamStatus = res.status;
      throw err;
    }
    const json = await res.json().catch(() => ({}));
    signal?.throwIfAborted();
    controller.signal.throwIfAborted();
    return {
      model: json.model ?? model,
      content: json.choices?.[0]?.message?.content ?? '',
      role: json.choices?.[0]?.message?.role ?? 'assistant',
      finishReason: json.choices?.[0]?.finish_reason ?? null,
      refused: Boolean(json.choices?.[0]?.message?.refusal),
      usage: json.usage ?? null,
    };
  } catch (err) {
    signal?.throwIfAborted();
    // 超时（AbortError）转换为可读错误
    if (err.name === 'AbortError') {
      const e = new Error(`DeepSeek API 调用超时（超过 ${timeoutMs}ms）`);
      e.status = 504;
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { chatComplete, DEFAULT_MODEL };
