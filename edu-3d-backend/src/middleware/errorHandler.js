// 统一错误处理中间件：捕获所有异常，返回友好响应，避免程序崩溃
const logger = require('./logger');

function errorHandler(err, req, res, next) {
  // multer 上传错误（如文件超限）归一化为 400 并给出中文提示
  if (err.name === 'MulterError') {
    err.status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      const limits = { lecture: '128 KB', image: '10 MB', file: '30 MB' };
      err.message = limits[err.field] ? `文件不能超过 ${limits[err.field]}` : '文件大小超出限制';
    }
  }

  const status = err.status || 500;
  // 业务层显式设置 status 的错误透传友好的中文 message；
  // 未知错误（如数据库底层异常）用通用提示，避免泄露技术细节
  const message = err.status ? err.message : '数据加载失败，请稍后重试';

  logger.error(
    JSON.stringify({ reqId: req.reqId, method: req.method, route: req.route?.path || null,
      error: err.code || err.name, userId: req.user?.user_id, status })
  );

  res.status(status).json({
    code: status,
    message,
  });
}

module.exports = errorHandler;
