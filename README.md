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

## 答疑评测

在 `edu-3d-backend` 运行 `node --test evaluation/qa-contract-test.js` 验证输入、引用、资料不足和错误处理。固定题集、基线与修订版的复测命令见 [答疑评测说明](edu-3d-backend/evaluation/README.md)。
