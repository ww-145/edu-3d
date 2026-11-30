// Express 应用初始化：中间件、路由、静态文件服务、统一错误处理
const path = require('path');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const logger = require('./middleware/logger');
const errorHandler = require('./middleware/errorHandler');
const healthRoutes = require('./routes/healthRoutes');
const modelRoutes = require('./routes/modelRoutes');
const generateRoutes = require('./routes/generateRoutes');
const qaRoutes = require('./routes/qaRoutes');
const qaTaskRoutes = require('./routes/qaTaskRoutes');
const authRoutes = require('./routes/authRoutes');
const knowledgeRoutes = require('./routes/knowledgeRoutes');
const { requireUser } = require('./middleware/auth');
const { canReadModelFile } = require('./models/modelModel');

const app = express();

app.use(cors({ origin: config.cors.origin }));
app.use(express.json());

// 请求日志中间件
app.use(logger.requestLogger);

// 业务路由
app.use('/api', healthRoutes);
app.use('/api', authRoutes);
app.use('/api', requireUser, modelRoutes, generateRoutes, qaRoutes, qaTaskRoutes, knowledgeRoutes);

// 模型文件静态服务（开发阶段存储于本地 storage/models，替代 OSS）
app.get('/models/:filename', requireUser, async (req, res, next) => {
  try {
    const { filename } = req.params;
    if (!/^[\p{L}\p{N}_.-]+\.(?:glb|gltf)$/iu.test(filename)
      || !await canReadModelFile(`/models/${filename}`, req.user)) {
      return res.status(404).json({ code: 404, message: '模型文件不存在' });
    }
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return res.sendFile(filename, { root: path.join(__dirname, '..', 'storage', 'models'), cacheControl: false });
  } catch (err) {
    next(err);
  }
});

// 404 兜底
app.use((req, res) => {
  res.status(404).json({ code: 404, message: '接口不存在' });
});

// 统一错误处理（必须放在最后）
app.use(errorHandler);

module.exports = app;
