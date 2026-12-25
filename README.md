# 3D 教学模型系统

教师可以上传 3D 模型或用文字、图片生成模型，每个模型至少绑定一份知识讲义。学生可以浏览已批准的模型，在详情页了解模型涉及的学科知识，也可以通过「建模讲解」学习制作方法。

- `edu-3d-frontend` 使用 Vue 3、Vite、Element Plus 和 Three.js。
- `edu-3d-backend` 使用 Node.js、Express 和 MySQL。AI 生成模型使用 Tripo，两类讲解可使用 DeepSeek 或本机 Ollama。

## 本地运行

### Windows 一键启动

安装 Node.js、npm 和 MySQL 后，双击仓库根目录的 `一键启动.cmd`。首次运行时，启动程序会根据 `.env.example` 创建本地配置，提示填写数据库及所需的 AI 服务信息，随后安装缺少的前后端依赖。

MySQL 服务正常运行后，启动程序可初始化新建或空数据库，也可以直接使用已有项目数据库。前后端启动成功后会自动打开注册页。关闭相应的服务终端可停止项目。

### 手动启动

准备 Node.js 20.19+ 的 20 系列或 22.12+、npm 和 MySQL。在 PowerShell 中从仓库根目录执行以下命令，填写生成的 `.env` 中的数据库配置。

```powershell
cd edu-3d-backend
npm ci
Copy-Item .env.example .env
```

新建本地数据库时运行一次 `npm run init-db`。该命令会重置示例表。已有项目数据库可直接用 `npm run dev` 启动后端，开发模式会在代码改动后自动重启服务。

```powershell
npm run dev
```

另开一个终端，从仓库根目录启动前端。

```powershell
cd edu-3d-frontend
npm ci
npm run dev
```

后端默认监听 3000。若该端口被系统保留或已占用，可把后端 `.env` 的 `PORT` 改为可用端口。前端会在启动时读取该配置，用于代理 API 和模型文件请求。

打开 [本地注册页](http://localhost:5173/register)。学生可以直接注册。教师注册使用本地 `TEACHER_SIGNUP_CODE`，演示值为 `123456`。文字和图片生成使用 `TRIPO_API_KEY`。讲解选择 DeepSeek 时需要 `DEEPSEEK_API_KEY`。

教师可以上传 30 MB 以内的自包含 GLB 或 glTF 文件，也可以使用 AI 生成模型。两个入口均须同时上传 UTF-8 的 Markdown 或纯文本讲义，单文件最大 128 KB。模型文件就绪后，教师可以批准发布。

### 在本机生成讲解

安装 [Ollama](https://docs.ollama.com/windows) 后，在 Ollama 服务运行时下载 `qwen3:4b`。首次下载需要联网，下载完成后，两类讲解可以在断网环境运行。

```powershell
ollama pull qwen3:4b
```

在 `edu-3d-backend/.env` 设置以下变量，再重启后端。

```dotenv
QA_PROVIDER=ollama
QA_OLLAMA_URL=http://127.0.0.1:11434
QA_OLLAMA_MODEL=qwen3:4b
```

项目通过本机 Ollama 运行讲解。需要混合检索时，可预先下载 `qwen3-embedding:0.6b`。Ollama 可通过 `OLLAMA_NO_CLOUD=1` 启用本地模式。切回 DeepSeek 时设置 `QA_PROVIDER=deepseek`，后端默认直连官方接口。

## 建模讲解与模型知识讲解

- 导航栏的「建模讲解」由 Agent 直接讲解建模、渲染、导出和打印流程，也可以追问缺少的条件，或调用长度换算工具。页面可展开查看执行过程。
- 创建模型的教师可以在详情页管理讲义，以及逐条添加或删除部位标注。详情页的「知识讲解」可查看概览、了解所选部位或提出学科知识问题。AI 回答检索当前模型绑定的教师讲义，并展示引用片段。
- 默认尝试连接本机 Ollama。运行 `ollama pull qwen3-embedding:0.6b` 下载向量模型，并让 Ollama 监听本机 11434 端口。需要筛选资料时，检索结合向量相似度和关键词相关性。Ollama 不可用时自动使用关键词检索，也可在 `.env` 中设 `QA_EMBEDDING_ENABLED=false`。
- 后端启动时自动升级数据库。缺少配套讲义的旧模型会退出模型库，原始记录和文件保留。教师可以用符合要求的模型文件和讲义重新创建。
- 单账号每分钟最多提交 12 次 AI 讲解请求。模型知识讲解最多尝试两次模型调用，建模讲解最多尝试三次。实验 10 的防护和验证方法见 [安全评测](edu-3d-backend/evaluation/experiment10/README.md)。

## 答疑评测

建模讲解从页面提交后台任务，可以在「最近任务」查看处理状态。刷新后会恢复同一任务，取消后可编辑自己的复习笔记或重新生成。任务、回答和笔记仅属提交账号，最近任务列表显示 20 条。终态记录自最后更新起保留 7 天，可手动删除。

处理过程中取消会阻止本次任务继续调用模型，并尝试中断已经发出的本地 HTTP 等待。远端服务可能仍完成已收到的请求。取消后的结果不会回写。后端重启也不会自动重发未完成任务，超过 3 分钟的活动任务会标记为中断，可手动重试。

在 `edu-3d-backend` 运行 `node --test evaluation/qa-contract-test.js` 验证输入、引用、资料不足和错误处理。固定题集、基线与修订版的复测命令见 [答疑评测说明](edu-3d-backend/evaluation/README.md)。

`node --test evaluation/course-retrieval-test.js` 可离线复测混合排序、缓存、失效回退和模型讲解依据。

[实验 9 可重复评测](edu-3d-backend/evaluation/experiment9/README.md)提供 25 个用例、基线与两轮迭代的结果，以及故障注入和复跑说明。

早期 Agent、通用建模 RAG、联网搜索及命令行演示见 [历史实验代码](edu-3d-backend/archive/README.md)。
