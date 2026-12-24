// 实验6 2.2 工具接口与参数约束：工具注册表
// 定义3个工具的名称、用途、Schema、实现；执行前程序检查工具名与参数。
const { search } = require('./ragService');
const { loadChunks } = require('./knowledgeService');
const { pool } = require('../../../../src/models/db');

const ALLOWED_SUBJECTS = ['math', 'physics', 'biology', 'chemistry', 'geography'];

// 工具白名单：只有在此注册的工具才能被 Agent 调用
const tools = {
  // ---- 工具1：知识库检索 ----
  search_knowledge_base: {
    name: 'search_knowledge_base',
    description: '在课程知识库中按关键词检索资料片段，返回匹配片段的编号、章节、内容和得分',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '检索关键词或问题描述，1~200字' },
      },
      required: ['query'],
    },
    async execute(args) {
      const query = String(args.query || '').trim().slice(0, 200);
      if (!query) throw new Error('参数 query 不能为空');
      const result = search(query);
      return {
        matched: result.matched,
        top_score: result.scored[0]?.score ?? 0,
        chunks_shown: result.chunks.length,
        chunks: result.chunks.map((c) => ({
          id: c.id,
          title: c.title,
          source: c.source,
          score: c.score,
          text: c.text.slice(0, 200), // 片段内容截断便于 Agent 阅读
        })),
        scored: result.scored,
      };
    },
  },

  // ---- 工具2：知识库统计 ----
  get_knowledge_stats: {
    name: 'get_knowledge_stats',
    description: '获取课程知识库整体统计：来源文件数、片段总数、总字符数、平均片段大小',
    parameters: { type: 'object', properties: {} },
    async execute() {
      const chunks = loadChunks();
      const files = [...new Set(chunks.map((c) => c.source))];
      const totalChars = chunks.reduce((s, c) => s + c.text.length, 0);
      return {
        files_count: files.length,
        chunks_count: chunks.length,
        total_chars: totalChars,
        avg_chunk_size: Math.round(totalChars / chunks.length),
        file_list: files,
      };
    },
  },

  // ---- 工具3：模型库查询 ----
  query_model_library: {
    name: 'query_model_library',
    description: '查询3D模型库中的模型列表，支持按名称关键词或学科筛选，返回模型ID、名称、学科、年级和审核状态',
    parameters: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '模型名称关键词，可选' },
        subject: { type: 'string', description: '学科：math/physics/biology/chemistry/geography，可选' },
      },
    },
    async execute(args) {
      let sql = 'SELECT model_id, name, subject, grade, audit_status FROM models WHERE 1=1';
      const params = [];
      if (args.keyword) {
        const kw = String(args.keyword).trim().slice(0, 50);
        sql += ' AND name LIKE ?';
        params.push(`%${kw}%`);
      }
      if (args.subject) {
        const subj = String(args.subject).trim();
        if (!ALLOWED_SUBJECTS.includes(subj)) {
          throw new Error(`无效学科 "${subj}"，允许值：${ALLOWED_SUBJECTS.join('、')}`);
        }
        sql += ' AND subject = ?';
        params.push(subj);
      }
      sql += ' ORDER BY created_at DESC LIMIT 10';
      const [rows] = await pool.query(sql, params);
      return { models: rows, total: rows.length };
    },
  },
};

// 根据名称获取工具（白名单校验的关键一环）
function getTool(name) {
  return tools[name] || null;
}

// 返回所有工具名列表（用于错误提示）
function getAllToolNames() {
  return Object.keys(tools);
}

// 返回所有工具的 Schema（用于生成系统提示词）
function getAllToolSchemas() {
  return Object.values(tools).map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}

module.exports = { getTool, getAllToolNames, getAllToolSchemas, tools };