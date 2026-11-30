// 控制层：健康检查接口
function getHealth(req, res) {
  res.json({
    code: 0,
    message: 'success',
    data: { status: 'ok', time: new Date().toISOString() },
  });
}

module.exports = { getHealth };
