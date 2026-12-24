// 数据访问层：模型数据操作，使用参数化查询防止 SQL 注入
const { pool } = require('./db');

// 学科枚举白名单（与数据库 ENUM、前端下拉一致）
const SUBJECTS = ['math', 'physics', 'biology', 'chemistry', 'geography'];

async function initModelLectures() {
  try {
    const [columns] = await pool.query("SHOW COLUMNS FROM models LIKE 'lecture'");
    if (!columns.length) await pool.query('ALTER TABLE models ADD COLUMN lecture JSON NULL');
  } catch (error) {
    if (error.code !== 'ER_DUP_FIELDNAME') throw error;
  }
}

// 列表查询：支持学科筛选、名称关键词搜索、分页
function visibilityCondition(viewer, params) {
  const published = "(audit_status = 'approved' AND model_path IS NOT NULL AND model_path <> '')";
  if (viewer.role !== 'teacher') return published;
  params.push(viewer.user_id);
  return `(${published} OR user_id = ?)`;
}

async function queryList({ subject, keyword, page, pageSize, viewer }) {
  const conditions = ['lecture IS NOT NULL'];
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
    SELECT model_id, name, subject, grade, audit_status, created_at, updated_at, model_path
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
           model_path, lecture, task_id, audit_status, reject_reason, created_at, updated_at
    FROM models WHERE model_id = ? AND lecture IS NOT NULL${visibility}
  `;
  const [rows] = await pool.query(sql, params);
  return rows[0] || null;
}

async function updateLectures(modelId, update) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      'SELECT user_id, lecture FROM models WHERE model_id = ? AND lecture IS NOT NULL FOR UPDATE',
      [modelId],
    );
    const lectures = update(rows[0]);
    await connection.execute('UPDATE models SET lecture = ? WHERE model_id = ?', [JSON.stringify(lectures), modelId]);
    await connection.commit();
    return lectures;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function canReadModelFile(modelPath, viewer) {
  const params = [modelPath];
  const visibility = visibilityCondition(viewer, params);
  const [rows] = await pool.execute(
    `SELECT 1 FROM models WHERE BINARY model_path = ? AND lecture IS NOT NULL AND ${visibility} LIMIT 1`,
    params
  );
  return rows.length > 0;
}

// 按 Tripo 任务 ID 查询模型
async function findByTaskId(taskId) {
  const sql = `
    SELECT model_id, user_id, name, subject, grade, prompt_text,
           model_path, audit_status, reject_reason, task_id, created_at, updated_at
    FROM models WHERE task_id = ? AND lecture IS NOT NULL
  `;
  const [rows] = await pool.query(sql, [taskId]);
  return rows[0] || null;
}

// 创建模型（手动创建），默认审核状态为 pending
async function create({ modelId, userId, name, subject, grade, promptText, modelPath, lecture }) {
  const sql = `
    INSERT INTO models (model_id, user_id, name, subject, grade, prompt_text, model_path, lecture, audit_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `;
  await pool.execute(sql, [modelId, userId, name, subject, grade, promptText, modelPath, JSON.stringify(lecture)]);
  return { model_id: modelId, audit_status: 'pending' };
}

// 创建模型（AI 生成，附带 Tripo 任务 ID），默认审核状态为 pending
async function createWithTask({ modelId, userId, name, subject, grade, promptText, taskId, lecture }) {
  const sql = `
    INSERT INTO models (model_id, user_id, name, subject, grade, prompt_text, model_path, audit_status, task_id, lecture)
    VALUES (?, ?, ?, ?, ?, ?, '', 'pending', ?, ?)
  `;
  await pool.execute(sql, [modelId, userId, name, subject, grade, promptText, taskId, JSON.stringify(lecture)]);
  return findByTaskId(taskId);
}

// 任务完成后更新模型文件路径
async function updateModelPathByTaskId(taskId, modelPath) {
  const [result] = await pool.execute(
    "UPDATE models SET model_path = ? WHERE task_id = ? AND model_path = '' AND lecture IS NOT NULL",
    [modelPath, taskId]
  );
  return result.affectedRows > 0;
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
  initModelLectures,
  queryList,
  findById,
  updateLectures,
  canReadModelFile,
  findByTaskId,
  create,
  createWithTask,
  updateModelPathByTaskId,
  updateModelPath,
  updateAuditStatus,
};
