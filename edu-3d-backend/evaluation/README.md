# 实验7 课后答疑原型

从后端目录运行。使用现有 MySQL 和本地 `.env`，其中 `DEEPSEEK_API_KEY` 由使用者配置。需要更换答疑模型时设置 `QA_MODEL`。模型需要支持 DeepSeek 非思考模式。

- 端到端入口为前端「课后答疑」和登录后可调用的 `POST /api/qa/ask`。请求体是 `{"question":"FDM和SLA打印方式有什么区别？"}`。
- `node --test evaluation/qa-contract-test.js` 在本地校验输入、阈值、引用、输出格式与超时。此命令不访问模型服务。
- `node evaluation/run-qa.js baseline results/experiment7/baseline.jsonl` 对照实验5的初版逻辑。
- `node evaluation/run-qa.js revised results/experiment7/revised.jsonl` 复测修订版。输出路径必须是新文件。两个批次均使用 `qa-cases.json`，串行、独立上下文、每题最多一次调用。
- 批测会把预设题和命中的课程片段发送到 DeepSeek 并可能产生接口费用。JSONL 逐条保存输出、调用用量、检索得分及状态。生产日志仅记分阶段诊断摘要，不写入原问题或模型原文。
- 正常题按样例的 `expected` 核对知识点，再逐条对照引用原文。边界题主要核对追问或资料不足提示，并检查是否给出无依据内容。自动引用检查只覆盖编号与本轮检索结果的对应关系。
- 实验7对照固定使用原三份讲义及关键词检索，便于复现旧版结果。网页的课后答疑和模型讲解同时使用补充讲义及教师发布的资料，并在本机向量服务可用时启用混合检索。

## 实验8答疑任务

从后端目录运行 `node --test evaluation/qa-task-e2e-test.js`。测试使用 `.env` 中的本机 MySQL 连接参数，数据库账号需要能创建和删除隔离测试库。模型网关在本地回放成功、慢请求、超时、拒答和无效引用，测试结束后清理临时库。服务接口使用 `/api/qa/tasks`，状态查询和取消、保存笔记、删除等操作都按当前登录者读取对应任务。
