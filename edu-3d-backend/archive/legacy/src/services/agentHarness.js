// 实验6 2.4/2.5 运行时 Harness：Agent 循环控制器
// 职责：任务输入→上下文组织→模型调用→工具分发→参数/权限检查→结果回传→停止控制→日志记录
const { chatComplete } = require('../../../../src/models/llmClient');
const { getTool, getAllToolNames, getAllToolSchemas } = require('./toolRegistry');

let taskIdCounter = 0;

// 构建 Agent 系统提示词（含工具 Schema + 输出格式）
function buildSystemPrompt() {
  const schemaLines = getAllToolSchemas().map(
    (s) => `- ${s.name}: ${s.description}\n  参数 Schema: ${JSON.stringify(s.parameters)}`
  );
  return `你是一个智能问答 Agent，可以调用工具获取信息，最终给出完整回答。

【可用工具】
${schemaLines.join('\n')}

【调用要求：严格输出 JSON，不要任何额外文字】
需要调用工具时：
{"tool": "工具名称", "arguments": {参数名: 参数值}}

信息足够后给出最终回答：
{"final": true, "answer": "完整回答内容", "summary": "一句话概括"}

【规则】
1. 每次回复只调用一个工具或给最终回答
2. 工具最多调用 5 次（含），达到上限必须给出最终回答
3. 工具返回错误时分析原因，最多重试 2 次再换工具
4. 回答必须基于工具返回的实际数据，不得编造`;
}

// ---------- 主入口 ----------
async function runAgent(task, options = {}) {
  const taskId = `T${String(++taskIdCounter).padStart(4, '0')}_${Date.now()}`;
  const maxSteps = options.maxSteps ?? 5;
  const totalDeadline = options.totalDeadline ?? 180000; // 总时限 3 分钟
  const stepTimeout = options.stepTimeout ?? 60000; // 单步超时 60s
  const startTime = Date.now();

  const log = {
    taskId,
    task,
    maxSteps,
    startTime: new Date().toISOString(),
    steps: [],
    status: 'running',
    error: null,
  };

  const messages = [
    { role: 'system', content: buildSystemPrompt() },
    { role: 'user', content: task },
  ];

  let finalAnswer = null;
  const toolErrorCount = {};

  for (let stepIdx = 0; stepIdx < maxSteps; stepIdx++) {
    const stepNum = stepIdx + 1;
    const stepStart = Date.now();
    const stepLog = {
      step: stepNum,
      model_response_abbr: '',
      tool: null,
      args: null,
      tool_result_abbr: '',
      error: null,
      ms: 0,
      type: null,
    };

    // 总时限检查
    if (Date.now() - startTime > totalDeadline) {
      stepLog.error = '超出总运行时限';
      stepLog.type = 'timeout';
      log.steps.push(stepLog);
      log.status = 'timeout';
      break;
    }

    try {
      // 步数上限到达时强制提示
      if (stepNum >= maxSteps) {
        messages.push({ role: 'user', content: '【已达到最大步数限制，请基于已有信息直接给出最终回答】' });
      }

      const res = await chatComplete({
        messages,
        model: 'deepseek-chat',
        temperature: 0.3,
        maxTokens: 1024,
      });

      stepLog.ms = Date.now() - stepStart;
      stepLog.model_response_abbr = (res.content || '').slice(0, 300);

      // 解析 JSON
      let parsed;
      try {
        const cleaned = res.content.replace(/```json\s*|\s*```/g, '').trim();
        parsed = JSON.parse(cleaned);
      } catch {
        const m = res.content.match(/\{[\s\S]*\}/);
        if (!m) throw new Error('无法从模型输出中解析 JSON: ' + (res.content || '').slice(0, 100));
        parsed = JSON.parse(m[0]);
      }

      // 最终回答
      if (parsed.final) {
        finalAnswer = {
          answer: parsed.answer || '',
          summary: parsed.summary || '',
        };
        stepLog.type = 'final';
        stepLog.tool_result_abbr = `answer: ${(parsed.answer || '').slice(0, 150)}`;
        log.steps.push(stepLog);
        log.status = 'completed';
        break;
      }

      // 工具调用
      if (parsed.tool) {
        const toolName = String(parsed.tool);
        const args = parsed.arguments || {};
        stepLog.tool = toolName;
        stepLog.args = args;
        stepLog.type = 'tool_call';

        // 白名单校验
        const tool = getTool(toolName);
        if (!tool) {
          stepLog.error = `工具 "${toolName}" 不存在`;
          messages.push({ role: 'assistant', content: res.content });
          messages.push({
            role: 'user',
            content: `错误：工具 "${toolName}" 不在白名单中。可用工具：${getAllToolNames().join('、')}`,
          });
          log.steps.push(stepLog);
          continue;
        }

        // 执行工具
        try {
          const result = await tool.execute(args);
          stepLog.tool_result_abbr = JSON.stringify(result).slice(0, 400);
          toolErrorCount[toolName] = 0;

          messages.push({ role: 'assistant', content: res.content });
          messages.push({
            role: 'user',
            content: `[工具结果] ${toolName} 返回：\n${JSON.stringify(result, null, 2)}`,
          });
        } catch (e) {
          stepLog.error = e.message;
          stepLog.type = 'tool_error';
          toolErrorCount[toolName] = (toolErrorCount[toolName] || 0) + 1;

          messages.push({ role: 'assistant', content: res.content });
          if (toolErrorCount[toolName] <= 2) {
            messages.push({
              role: 'user',
              content: `[工具错误] ${toolName} 执行失败（第${toolErrorCount[toolName]}次）：${e.message}。请检查参数后重试。`,
            });
          } else {
            messages.push({
              role: 'user',
              content: `[工具错误] ${toolName} 已重试2次仍然失败。请停止调用此工具，基于已有信息给出最终回答。`,
            });
          }
        }
      } else {
        stepLog.error = '模型输出缺少 tool 或 final 字段';
        stepLog.type = 'invalid';
        messages.push({ role: 'assistant', content: res.content });
        messages.push({
          role: 'user',
          content: '请严格按格式输出：{"tool":"工具名","arguments":{...}} 或 {"final":true,"answer":"...","summary":"..."}',
        });
      }

      log.steps.push(stepLog);
    } catch (e) {
      stepLog.error = e.message;
      stepLog.ms = Date.now() - stepStart;
      stepLog.type = 'exception';
      log.steps.push(stepLog);
      log.status = 'error';
      log.error = e.message;
      break;
    }
  }

  if (!finalAnswer && log.status === 'running') {
    log.status = 'max_steps_reached';
  }

  log.totalMs = Date.now() - startTime;
  log.totalSteps = log.steps.length;

  return { taskId, finalAnswer, log };
}

module.exports = { runAgent, buildSystemPrompt };