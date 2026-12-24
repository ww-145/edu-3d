// 环境配置读取：全部通过环境变量覆盖，提供本地开发默认值
require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'edu_3d',
  },
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
  },
  auth: {
    teacherCode: process.env.TEACHER_SIGNUP_CODE || '',
    secureCookie: process.env.SESSION_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
  },
  tripo: {
    baseUrl: process.env.TRIPO_BASE_URL || 'https://openapi.tripo3d.com/v3',
    apiKey: process.env.TRIPO_API_KEY || '',
  },
  deepseek: {
    baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
    apiKey: process.env.DEEPSEEK_API_KEY || '',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
    direct: process.env.DEEPSEEK_DIRECT !== 'false',
    // 单次对话调用超时（毫秒）
    timeoutMs: parseInt(process.env.DEEPSEEK_TIMEOUT || '120000', 10),
  },
};
