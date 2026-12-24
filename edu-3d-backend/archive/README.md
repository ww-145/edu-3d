# 历史实验代码

`legacy` 保存早期课后答疑、RAG、Agent 及联网搜索的实验实现、命令行脚本和示例讲义。正式后端入口从 `edu-3d-backend/src/` 加载当前实现。

从后端目录运行历史脚本时使用新的路径，例如 `node archive/legacy/scripts/chunk-inspect.js`。实验 7 的批测仍通过 `evaluation/run-qa.js` 运行，引用归档实现。实验 9 使用固定 Git 版本和原始评测快照。

`legacy/retired-tests` 保留已退役联网功能的 HTTP 测试源码，供历史报告核对。它们需要对应的旧服务环境。实验 10 的历史起点及结果保存在 `evaluation/experiment10/`。
