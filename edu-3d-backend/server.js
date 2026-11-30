// 后端启动入口：检测数据库连接后启动 HTTP 服务
const app = require('./src/app');
const config = require('./src/config');
const { testConnection } = require('./src/models/db');
const { initSessions } = require('./src/services/userService');
const { initCourseDocuments } = require('./src/services/courseDocuments');
const qaTasks = require('./src/models/qaTaskModel');
const logger = require('./src/middleware/logger');

const PORT = config.port;

async function start() {
  try {
    await testConnection();
    await initSessions();
    await initCourseDocuments();
    await qaTasks.initQaTasks();
    await qaTasks.cleanup();
    setInterval(() => qaTasks.cleanup().catch((err) => logger.error(`答疑任务清理失败: ${err.code || err.name}`)), 3600000).unref();
    logger.info(
      `数据库连接成功: ${config.db.host}:${config.db.port}/${config.db.database}`
    );
    app.listen(PORT, () => {
      logger.info(`服务已启动: http://localhost:${PORT}`);
    });
  } catch (err) {
    // 数据库不可用时打印错误日志并退出，避免带病运行
    logger.error(`数据库初始化失败，服务启动中止: ${err.message}`);
    process.exit(1);
  }
}

start();
