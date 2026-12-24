// 后端启动入口：检测数据库连接后启动 HTTP 服务
const app = require('./src/app');
const config = require('./src/config');
const qa = require('./src/config/qa');
const { testConnection } = require('./src/models/db');
const { initSessions } = require('./src/services/userService');
const { initModelLectures } = require('./src/models/modelModel');
const { initAnnotationPositions } = require('./src/models/annotationModel');
const qaTasks = require('./src/models/qaTaskModel');
const logger = require('./src/middleware/logger');

const PORT = config.port;

async function start() {
  try {
    await testConnection();
    await initSessions();
    await initModelLectures();
    await initAnnotationPositions();
    await qaTasks.initQaTasks();
    await qaTasks.cleanup();
    setInterval(() => qaTasks.cleanup().catch((err) => logger.error(`答疑任务清理失败: ${err.code || err.name}`)), 3600000).unref();
    logger.info(
      `数据库连接成功: ${config.db.host}:${config.db.port}/${config.db.database}`
    );
    app.listen(PORT, () => {
      logger.info(`服务已启动: http://localhost:${PORT}`);
      const providers = { deepseek: config.deepseek.direct ? 'DeepSeek 直连' : 'DeepSeek', ollama: '本机 Ollama' };
      logger.info(`讲解服务 ${Object.hasOwn(providers, qa.provider) ? providers[qa.provider] : 'QA_PROVIDER 配置无效'}`);
    }).once('error', (err) => {
      const advice = ['EACCES', 'EADDRINUSE'].includes(err.code)
        ? '。请在后端 .env 的 PORT 中设置一个可用端口，然后重启前后端。'
        : '';
      logger.error(`HTTP 服务无法监听端口 ${PORT}（${err.code || err.message}）${advice}`);
      process.exit(1);
    });
  } catch (err) {
    // 数据库不可用时打印错误日志并退出，避免带病运行
    logger.error(`数据库初始化失败，服务启动中止: ${err.message}`);
    process.exit(1);
  }
}

start();
