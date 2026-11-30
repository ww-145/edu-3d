// 数据访问层：模型数据操作，使用参数化查询防止 SQL 注入
const { pool } = require('./db');

// 学科枚举白名单（与数据库 ENUM、前端下拉一致）
const SUBJECTS = ['math', 'physics', 'biology', 'chemistry', 'geography'];

// 列表查询：支持学科筛选、名称关键词搜索、分页
function visibilityCondition(viewer, params) {
  if (viewer.role !== 'teacher') return "audit_status = 'approved'";
  params.push(viewer.user_id);
  return "(audit_status = 'approved' OR user_id = ?)";
}

async function queryList({ subject, keyword, page, pageSize, viewer }) {
  const conditions = [];
  const params = [];
  if (viewer) conditions.push(visibilityCondition(viewer, params));

  if (subject) {
    conditions.push('subject = ?');
    params.push(subject);
  }
  if (keyword) {
    conditions.push('name LIKE ?');
    params.push(`%${keyword}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (page - 1) * pageSize;

  const countSql = `SELECT COUNT(*) AS total FROM models ${where}`;
  const [countRows] = await pool.query(countSql, params);
  const total = countRows[0].total;

  const listSql = `
    SELECT model_id, name, subject, grade, audit_status, created_at
    FROM models ${where}
    ORDER BY created_at DESC, model_id DESC
    LIMIT ? OFFSET ?
  `;
  const [rows] = await pool.query(listSql, [...params, pageSize, offset]);

  return { list: rows, total };
}

// 按 ID 查询模型详情
async function findById(modelId, viewer) {
  const params = [modelId];
  const visibility = viewer ? ` AND ${visibilityCondition(viewer, params)}` : '';
  const sql = `
    SELECT model_id, user_id, name, subject, grade, prompt_text,
           model_path, audit_status, reject_reason, created_at, updated_at
    FROM models WHERE model_id = ?${visibility}
  `;
  const [rows] = await pool.query(sql, params);
  return rows[0] || null;
}

async function canReadModelFile(modelPath, viewer) {
  const params = [modelPath];
  const visibility = visibilityCondition(viewer, params);
  const [rows] = await pool.execute(
    `SELECT 1 FROM models WHERE BINARY model_path = ? AND ${visibility} LIMIT 1`,
    params
  );
  return rows.length > 0;
}

// 按 Tripo 任务 ID 查询模型
async function findByTaskId(taskId) {
  const sql = `
    SELECT model_id, user_id, name, subject, grade, prompt_text,
           model_path, audit_status, reject_reason, task_id, created_at, updated_at
    FROM models WHERE task_id = ?
  `;
  const [rows] = await pool.query(sql, [taskId]);
  return rows[0] || null;
}

// 创建模型（手动创建），默认审核状态为 pending
async function create({ modelId, userId, name, subject, grade, promptText, modelPath }) {
  const sql = `
    INSERT INTO models (model_id, user_id, name, subject, grade, prompt_text, model_path, audit_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
  `;
  await pool.query(sql, [modelId, userId, name, subject, grade, promptText, modelPath]);
  return findById(modelId);
}

// 创建模型（AI 生成，附带 Tripo 任务 ID），默认审核状态为 pending
async function createWithTask({ modelId, userId, name, subject, grade, promptText, taskId }) {
  const sql = `
    INSERT INTO models (model_id, user_id, name, subject, grade, prompt_text, model_path, audit_status, task_id)
    VALUES (?, ?, ?, ?, ?, ?, '', 'pending', ?)
  `;
  await pool.query(sql, [modelId, userId, name, subject, grade, promptText, taskId]);
  return findByTaskId(taskId);
}

// 任务完成后更新模型文件路径
async function updateModelPathByTaskId(taskId, modelPath) {
  const sql = `UPDATE models SET model_path = ? WHERE task_id = ?`;
  await pool.query(sql, [modelPath, taskId]);
  return findByTaskId(taskId);
}

// 按模型 ID 更新模型文件路径（上传/切换模型文件）
async function updateModelPath(modelId, modelPath) {
  const sql = `UPDATE models SET model_path = ? WHERE model_id = ?`;
  await pool.query(sql, [modelPath, modelId]);
  return findById(modelId);
}

// 更新审核状态（批准/拒绝）
async function updateAuditStatus(modelId, status, rejectReason) {
  const sql = `
    UPDATE models
    SET audit_status = ?, reject_reason = ?
    WHERE model_id = ?
  `;
  await pool.query(sql, [status, rejectReason || null, modelId]);
  return findById(modelId);
}

module.exports = {
  SUBJECTS,
  queryList,
  findById,
  canReadModelFile,
  findByTaskId,
  create,
  createWithTask,
  updateModelPathByTaskId,
  updateModelPath,
  updateAuditStatus,
};
