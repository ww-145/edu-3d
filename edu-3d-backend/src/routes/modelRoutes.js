// 模型相关路由
const express = require('express');
const modelController = require('../controllers/modelController');
const qaController = require('../controllers/qaController');
const { validateCreateModel } = require('../middleware/validator');
const validateAudit = require('../middleware/validateAudit');
const { uploadModelFile, uploadLecture } = require('../middleware/upload');
const { requireTeacher } = require('../middleware/auth');
const { limitQa } = require('../middleware/qaRateLimit');

const router = express.Router();

router.get('/models', modelController.getModels);
router.get('/models/:id', modelController.getModelById);
router.post('/models/:id/lectures', requireTeacher, uploadLecture, modelController.changeLectures);
router.put('/models/:id/lectures/:lectureId', requireTeacher, uploadLecture, modelController.changeLectures);
router.delete('/models/:id/lectures/:lectureId', requireTeacher, modelController.changeLectures);
router.post('/models/:id/annotations', requireTeacher, modelController.addAnnotation);
router.delete('/models/:id/annotations/:annotationId', requireTeacher, modelController.deleteAnnotation);
router.post('/models/:id/explanation', limitQa, qaController.explain);
router.post('/models', requireTeacher, uploadModelFile.fields([
  { name: 'file', maxCount: 1 }, { name: 'lecture', maxCount: 1 },
]), validateCreateModel, modelController.createModel);
// 上传/切换模型的3D文件（仅创建者本人）
router.post('/models/:id/upload', requireTeacher, uploadModelFile.single('file'), modelController.uploadModelFile);
router.post('/models/:id/audit', requireTeacher, validateAudit, modelController.auditModel);

module.exports = router;
