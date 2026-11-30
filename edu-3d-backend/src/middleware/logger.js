// 日志中间件：使用 winston 记录请求日志和错误日志，按日期分割并保留最近 7 天
const path = require('path');
const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');

const logDir = path.join(__dirname, '..', '..', 'logs');

const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ level, message, timestamp }) => `${timestamp} [${level.toUpperCase()}] ${message}`)
);

// 访问日志（INFO 及以上写入 access）
const accessTransport = new DailyRotateFile({
  filename: path.join(logDir, 'access-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  maxFiles: '7d',
  level: 'info',
  format: fileFormat,
});

// 错误日志（ERROR 写入 error）
const errorTransport = new DailyRotateFile({
  filename: path.join(logDir, 'error-%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  maxFiles: '7d',
  level: 'error',
  format: fileFormat,
});

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  transports: [accessTransport, errorTransport],
});

// 控制台输出便于开发调试
if (process.env.NODE_ENV !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp({ format: 'HH:mm:ss' }),
        winston.format.printf(({ level, message, timestamp }) => `${timestamp} ${level} ${message}`)
      ),
    })
  );
}

// 请求日志中间件：记录方法、路径、请求参数、用户、状态码与耗时
function requestLogger(req, res, next) {
  const start = Date.now();
  const reqId = `req-${Math.random().toString(36).slice(2, 10)}`;
  req.reqId = reqId;

  res.on('finish', () => {
    const duration = Date.now() - start;
    const userId = req.user?.user_id || '-';
    const query = JSON.stringify(req.query || {});
    logger.info(
      `${reqId} ${req.method} ${req.originalUrl} query=${query} userId=${userId} status=${res.statusCode} duration=${duration}ms`
    );
  });
  next();
}

module.exports = logger;
module.exports.requestLogger = requestLogger;
