# 3D 教学模型系统

教师可以从文字或图片生成 3D 模型，也可以上传、预览和审核自己创建的模型。学生可以浏览已批准的模型、查看部位讲解，并使用带讲义出处的课后答疑。

- `edu-3d-frontend` 使用 Vue 3、Vite、Element Plus 和 Three.js。
- `edu-3d-backend` 使用 Node.js、Express 和 MySQL。AI 生成模型使用 Tripo，课后答疑使用 DeepSeek 和本地课程知识库。

## 本地运行

准备 Node.js 20 或更新版本、npm 和 MySQL。在 PowerShell 中从仓库根目录执行以下命令，填写生成的 `.env` 中的数据库配置。

```powershell
cd edu-3d-backend
npm ci
Copy-Item .env.example .env
```

新建本地数据库时运行一次 `npm run init-db`。该命令会重置示例表，已有项目数据库可直接用 `npm start` 启动。

```powershell
npm start
```

另开一个终端，从仓库根目录启动前端。

```powershell
cd edu-3d-frontend
npm ci
npm run dev
```

打开 [本地注册页](http://localhost:5173/register)。学生可以直接注册。教师注册需要本地 `TEACHER_SIGNUP_CODE`。如需体验文字或图片生成，请配置 `TRIPO_API_KEY`。如需体验课后答疑，请配置 `DEEPSEEK_API_KEY`。

模型文件保存在后端本地存储。初次运行时，没有对应文件的示例记录会显示占位模型。教师可以上传 GLB 或 glTF 文件，也可以使用 AI 生成模型。

## 课程资料与模型讲解

- 教师在「课程资料」上传 UTF-8 的 Markdown 或纯文本讲义，单文件最大 128 KB。发布后，资料立即进入课后答疑和模型讲解的检索范围。上传者可移除自己的资料。
- 在模型详情页点击「生成模型讲解」查看讲义与标注支持的说明。选中部位后可只讲解该部位，再次点击这个标注可恢复整模讲解。讲解读取模型记录与课程资料，由引用标明来源。
- 默认尝试连接本机 Ollama。运行 `ollama pull qwen3-embedding:0.6b` 下载向量模型，并让 Ollama 监听本机 11434 端口。课后答疑会混合向量相似度与关键词相关性排序。Ollama 不可用时自动使用关键词检索，也可在 `.env` 中设 `QA_EMBEDDING_ENABLED=false`。生成回答仍使用配置的 DeepSeek 接口。
- 后端重启会自动创建课程资料表。已有数据库可直接启动。

## 答疑评测

课后答疑从页面提交后台任务，可以在「最近任务」查看处理状态。刷新后会恢复同一任务，取消后可编辑自己的复习笔记或重新生成。任务、回答引用快照及笔记仅属提交账号，最近任务列表显示 20 条。终态记录自最后更新起保留 7 天，可手动删除。后端自动创建任务表，升级已有数据库时直接重启。

处理过程中取消会阻止本次任务继续调用模型，并尝试中断已经发出的本地 HTTP 等待。远端服务可能仍完成已收到的请求。取消后的结果不会回写。后端重启也不会自动重发未完成任务，超过 3 分钟的活动任务会标记为中断，可手动重试。

在 `edu-3d-backend` 运行 `node --test evaluation/qa-contract-test.js` 验证输入、引用、资料不足和错误处理。固定题集、基线与修订版的复测命令见 [答疑评测说明](edu-3d-backend/evaluation/README.md)。

`node --test evaluation/course-retrieval-test.js` 可离线复测混合排序、缓存、失效回退和模型讲解依据。
