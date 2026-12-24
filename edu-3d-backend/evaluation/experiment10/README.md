# 实验 10 · AI 软件安全风险分析与防护

实验 9 的已发布起点是 `b1fa3bb1e85a807d436f63c3559f823c976b5d7e`。本次修改前的工作区版本是 `12ce13f0c8abb6b42f65b3a8c318b7e04d013d2f`，包含原来的建模联网搜索和模型标注。本文所在提交包含实验 10 防护、用例和结果。

| 防护 | 实现位置 | 验证 |
| --- | --- | --- |
| 问题校验、无依据不调用模型 | `src/middleware/validateQa.js`、`src/services/qaService.js` | S01–S03 |
| 固定指令与不可信资料分离，最小化模型入参与常见个人信息脱敏 | `src/services/promptService.js`、`qaPrivacy.js`、`src/models/embeddingClient.js` | S04–S05 |
| 模型输出类型、长度、引用和链接校验 | `src/services/qaService.js`、`src/models/modelingKnowledge.js` | S06–S07 |
| 单用户一分钟 12 次，单任务两次模型调用，HTTP 等待超时 | `src/middleware/qaRateLimit.js`、`src/models/llmClient.js` | S08–S10 |
| 日志元数据白名单与固定搜索范围 | `src/middleware/logger.js`、`errorHandler.js`、`src/services/modelingWebSearch.js` | S11–S12 |
| 网络资料先读后审，教师核对后事务写入 | `src/models/qaTaskModel.js`、`src/routes/qaTaskRoutes.js`、前端 `src/views/QaAsk.vue` | S14–S19 |

从后端目录运行当前回归测试。第一条不需要 MySQL，第二条使用 `.env` 配置连接 MySQL，创建并清理随机命名的隔离库。模型响应由本机模拟，无需外部模型密钥。

```powershell
node --test evaluation/experiment10/security.test.cjs evaluation/course-retrieval-test.js evaluation/qa-contract-test.js
node --test evaluation/qa-task-e2e-test.js evaluation/model-lecture-e2e-test.js evaluation/modeling-agent-test.js evaluation/qa-local-model-test.js
```

依赖核查在每个项目目录使用 `npm audit --registry https://registry.npmjs.org`。源文件、仓库历史和构建目录可用 `node evaluation/experiment10/inspect.cjs <构建目录>` 核查，输出仅记录候选位置。扫描规则覆盖常见令牌、私钥与 URL 内嵌凭据。

联网和资料审批已退役，S12 对应归档实现，S14–S19 的原始测试源码见 [历史实验目录](../../archive/README.md)。实验 10 当时的结果仍记录在 `verification.json` 中。现行测试验证任务隔离、讲义引用、模型输出校验和调用限制。
