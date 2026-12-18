-- 数据库初始化脚本：创建数据库和核心表
-- 执行方式：npm run init-db（通过 scripts/init-db.js 调用 mysql2 执行）

CREATE DATABASE IF NOT EXISTS edu_3d DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE edu_3d;

-- 重置表（保持脚本可重复执行）
DROP TABLE IF EXISTS user_sessions;
DROP TABLE IF EXISTS knowledge_documents;
DROP TABLE IF EXISTS modeling_web_sources;
DROP TABLE IF EXISTS qa_tasks;
DROP TABLE IF EXISTS annotations;
DROP TABLE IF EXISTS models;
DROP TABLE IF EXISTS users;

-- 用户表
CREATE TABLE users (
  user_id VARCHAR(32) PRIMARY KEY COMMENT '用户ID',
  username VARCHAR(50) NOT NULL UNIQUE COMMENT '用户名',
  password_hash VARCHAR(255) NOT NULL COMMENT '密码哈希',
  role ENUM('teacher', 'student') NOT NULL DEFAULT 'teacher' COMMENT '角色',
  email VARCHAR(100) COMMENT '邮箱',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 模型表
CREATE TABLE models (
  model_id VARCHAR(32) PRIMARY KEY COMMENT '模型ID',
  lecture JSON NULL COMMENT '教师上传的模型讲义',
  user_id VARCHAR(32) NOT NULL COMMENT '创建者用户ID',
  name VARCHAR(100) NOT NULL COMMENT '模型名称',
  subject ENUM('math', 'physics', 'biology', 'chemistry', 'geography') NOT NULL COMMENT '学科',
  grade VARCHAR(20) COMMENT '年级',
  prompt_text TEXT COMMENT '生成提示词/描述文本',
  model_path VARCHAR(500) COMMENT '模型文件路径',
  audit_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending' COMMENT '审核状态',
  reject_reason TEXT COMMENT '拒绝原因',
  task_id VARCHAR(64) COMMENT 'Tripo生成任务ID（AI生成模型时使用）',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_audit_status (audit_status),
  INDEX idx_task_id (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 标注表
CREATE TABLE annotations (
  anno_id VARCHAR(32) PRIMARY KEY COMMENT '标注ID',
  model_id VARCHAR(32) NOT NULL COMMENT '所属模型ID',
  name VARCHAR(50) NOT NULL COMMENT '部位名称',
  position_x FLOAT NULL DEFAULT NULL COMMENT 'X坐标',
  position_y FLOAT NULL DEFAULT NULL COMMENT 'Y坐标',
  position_z FLOAT NULL DEFAULT NULL COMMENT 'Z坐标',
  description TEXT COMMENT '讲解文字',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_model_id (model_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
