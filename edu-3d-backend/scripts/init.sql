-- 数据库初始化脚本：创建数据库、三张核心表并插入样例数据
-- 执行方式：npm run init-db（通过 scripts/init-db.js 调用 mysql2 执行）

CREATE DATABASE IF NOT EXISTS edu_3d DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE edu_3d;

-- 重置表（保持脚本可重复执行）
DROP TABLE IF EXISTS user_sessions;
DROP TABLE IF EXISTS knowledge_documents;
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
  position_x FLOAT NOT NULL DEFAULT 0 COMMENT 'X坐标',
  position_y FLOAT NOT NULL DEFAULT 0 COMMENT 'Y坐标',
  position_z FLOAT NOT NULL DEFAULT 0 COMMENT 'Z坐标',
  description TEXT COMMENT '讲解文字',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_model_id (model_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 样例数据：1 个测试教师 + 3 个示例模型 + 对应标注
INSERT INTO users (user_id, username, password_hash, role, email) VALUES
  ('u_001', 'teacher01', '$2b$10$examplesamplehashfordevelopmentonly', 'teacher', 'teacher01@example.com');

INSERT INTO models (model_id, user_id, name, subject, grade, prompt_text, model_path, audit_status) VALUES
  ('m_001', 'u_001', '人体心脏结构', 'biology', '初一',
   '人体心脏结构，包含心房、心室、瓣膜和主要血管',
   '/models/heart.glb', 'approved'),
  ('m_002', 'u_001', '植物细胞结构', 'biology', '高一',
   '植物细胞结构，包含细胞壁、细胞膜、细胞核、叶绿体、液泡',
   '/models/plant_cell.glb', 'pending'),
  ('m_003', 'u_001', '地球内部结构', 'geography', '初一',
   '地球内部结构，包含地壳、地幔、地核',
   '/models/earth.glb', 'approved');

INSERT INTO annotations (anno_id, model_id, name, position_x, position_y, position_z, description) VALUES
  ('a_001', 'm_001', '左心房', 1.2, 0.5, 0.3, '左心房是心脏的四个腔室之一，接收肺静脉回流的含氧血液。'),
  ('a_002', 'm_001', '左心室', 1.3, -0.6, 0.2, '左心室负责将含氧血液泵入主动脉，输送到全身。'),
  ('a_003', 'm_001', '主动脉瓣', 1.5, 0.2, -0.1, '主动脉瓣位于左心室与主动脉之间，防止血液倒流回心室。'),
  ('a_004', 'm_002', '细胞壁', -1.8, 0.0, 0.0, '细胞壁是植物细胞特有的结构，起支持和保护作用。'),
  ('a_005', 'm_002', '细胞核', 0.0, 0.2, 0.4, '细胞核是细胞的控制中心，含有遗传物质。'),
  ('a_006', 'm_002', '叶绿体', 0.8, -0.5, -0.3, '叶绿体是光合作用的场所，含有叶绿素。'),
  ('a_007', 'm_003', '地壳', 0.0, 1.6, 0.0, '地壳是地球最外层的岩石圈，平均厚度约17千米。'),
  ('a_008', 'm_003', '地幔', 0.0, 0.4, 0.0, '地幔位于地壳之下，是地球体积最大的圈层。'),
  ('a_009', 'm_003', '地核', 0.0, -1.2, 0.0, '地核是地球的最内层，主要由铁和镍组成，温度极高。');
