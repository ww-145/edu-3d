const { pool } = require('./db');
const { isWebSource, saveSources } = require('./modelingKnowledge');

const RETENTION_DAYS = 7;
const STALE_MINUTES = 3;
const activeStates = "('queued', 'running')";
const columns = 'task_id, request_key, question, search_web, state, result_json, note, error, created_at, updated_at, note_saved_at';

async function initQaTasks() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS qa_tasks (
      task_id CHAR(36) PRIMARY KEY,
      user_id VARCHAR(32) NOT NULL,
      request_key CHAR(36) NOT NULL,
      question VARCHAR(200) NOT NULL,
      search_web TINYINT(1) NOT NULL DEFAULT 0,
      state ENUM('queued','running','succeeded','failed','cancelled') NOT NULL,
      result_json JSON NULL,
      note TEXT NULL,
      error VARCHAR(64) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      note_saved_at DATETIME(3) NULL,
      UNIQUE KEY uq_qa_request (user_id, request_key),
      KEY idx_qa_user_time (user_id, created_at),
      KEY idx_qa_cleanup (updated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  const [searchColumns] = await pool.query("SHOW COLUMNS FROM qa_tasks LIKE 'search_web'");
  if (!searchColumns.length) {
    try {
      await pool.query('ALTER TABLE qa_tasks ADD COLUMN search_web TINYINT(1) NOT NULL DEFAULT 0');
    } catch (error) {
      if (error.code !== 'ER_DUP_FIELDNAME') throw error;
    }
  }
}

function decode(row) {
  if (!row) return null;
  const { result_json: raw, ...data } = row;
  return { ...data, result: typeof raw === 'string' ? JSON.parse(raw) : raw };
}

async function findByKey(userId, key) {
  const [[row]] = await pool.execute(
    `SELECT ${columns} FROM qa_tasks WHERE user_id = ? AND request_key = ?`, [userId, key]
  );
  return decode(row);
}

async function create(id, userId, key, question, searchWeb = false) {
  try {
    await pool.execute(
      "INSERT INTO qa_tasks (task_id,user_id,request_key,question,search_web,state) VALUES (?,?,?,?,?,'queued')",
      [id, userId, key, question, searchWeb ? 1 : 0]
    );
    return { task: await findByKey(userId, key), created: true };
  } catch (err) {
    if (err.code !== 'ER_DUP_ENTRY') throw err;
    const task = await findByKey(userId, key);
    if (!task) throw err;
    return { task, created: false };
  }
}

async function get(id, userId) {
  const [[row]] = await pool.execute(
    `SELECT ${columns} FROM qa_tasks WHERE task_id = ? AND user_id = ?`, [id, userId]
  );
  return decode(row);
}

async function list(userId) {
  const [rows] = await pool.execute(
    `SELECT task_id, question, search_web, state, created_at, updated_at, note_saved_at FROM qa_tasks
     WHERE user_id = ? ORDER BY created_at DESC, task_id DESC LIMIT 20`, [userId]
  );
  return rows;
}

async function approveSources(id, userId, sourceIds) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[row]] = await connection.execute(
      `SELECT ${columns} FROM qa_tasks WHERE task_id = ? AND user_id = ? FOR UPDATE`, [id, userId]
    );
    const task = decode(row);
    if (!task) throw Object.assign(new Error('找不到这条答疑任务'), { status: 404 });
    const review = task.result?.webSearch;
    const expected = review?.reviewIds;
    if (task.state !== 'succeeded' || !task.search_web || !Array.isArray(expected) || expected.length !== sourceIds.length
      || !sourceIds.every(sourceId => expected.includes(sourceId))) {
      throw Object.assign(new Error('资料与本次待确认的引用不一致'), { status: 409 });
    }
    if (review.status === 'saved') {
      await connection.commit();
      return { task, written: false };
    }
    if (review.status !== 'review' || !Number.isFinite(review.reviewUntil) || Date.now() >= review.reviewUntil) {
      throw Object.assign(new Error('资料确认已过期，请重新发起联网答疑'), { status: 409 });
    }
    const sources = task.result.sources.filter(source => sourceIds.includes(source.id) && isWebSource(source));
    if (sources.length !== sourceIds.length) {
      throw Object.assign(new Error('存在无效的资料引用，请重新发起联网答疑'), { status: 409 });
    }
    await saveSources(sources, connection);
    const result = { ...task.result, webSearch: { ...review, status: 'saved', saved: sources.length } };
    await connection.execute('UPDATE qa_tasks SET result_json = ? WHERE task_id = ? AND user_id = ?',
      [JSON.stringify(result), id, userId]);
    await connection.commit();
    return { task: { ...task, result }, written: true };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function claim(id, userId) {
  const [update] = await pool.execute(
    "UPDATE qa_tasks SET state = 'running' WHERE task_id = ? AND user_id = ? AND state = 'queued'",
    [id, userId]
  );
  return update.affectedRows === 1;
}

async function finish(id, userId, state, result, issue = null) {
  await pool.execute(
    "UPDATE qa_tasks SET state = ?, result_json = ?, error = ? WHERE task_id = ? AND user_id = ? AND state = 'running'",
    [state, result ? JSON.stringify(result) : null, issue, id, userId]
  );
}

async function cancel(id, userId) {
  const [result] = await pool.execute(
    `UPDATE qa_tasks SET state = 'cancelled' WHERE task_id = ? AND user_id = ? AND state IN ${activeStates}`,
    [id, userId]
  );
  return result.affectedRows === 1;
}

async function saveNote(id, userId, note) {
  const [result] = await pool.execute(
    `UPDATE qa_tasks SET note = ?, note_saved_at = CURRENT_TIMESTAMP(3)
     WHERE task_id = ? AND user_id = ? AND state NOT IN ${activeStates}`,
    [note, id, userId]
  );
  return result.affectedRows === 1;
}

async function remove(id, userId) {
  const [result] = await pool.execute(
    `DELETE FROM qa_tasks WHERE task_id = ? AND user_id = ? AND state NOT IN ${activeStates}`, [id, userId]
  );
  return result.affectedRows === 1;
}

async function recoverStale() {
  await pool.query(`
    UPDATE qa_tasks SET state = 'failed', error = 'interrupted'
    WHERE state IN ${activeStates} AND updated_at < NOW(3) - INTERVAL ${STALE_MINUTES} MINUTE
  `);
}

async function cleanup() {
  await recoverStale();
  await pool.query(`
    DELETE FROM qa_tasks WHERE state NOT IN ${activeStates}
    AND updated_at < NOW(3) - INTERVAL ${RETENTION_DAYS} DAY
  `);
}

module.exports = { initQaTasks, create, get, list, approveSources, claim, finish, cancel, saveNote, remove, recoverStale, cleanup };
