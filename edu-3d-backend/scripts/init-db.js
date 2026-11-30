// 数据库初始化脚本：读取 init.sql 并执行（等价于 mysql -u root -p < scripts/init.sql）
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../src/config');

async function init() {
  const sqlPath = path.join(__dirname, 'init.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  // 连接 MySQL 服务器（不指定数据库，脚本内含 CREATE DATABASE / USE）
  const conn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
  });

  try {
    await conn.query(sql);
    console.log(`数据库初始化完成：${config.db.host}:${config.db.port}/${config.db.database}`);
    console.log('已创建表：users, models, annotations，并插入样例数据');
  } finally {
    await conn.end();
  }
}

init().catch((err) => {
  console.error('数据库初始化失败：', err.message);
  process.exit(1);
});
