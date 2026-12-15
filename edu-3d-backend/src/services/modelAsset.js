const path = require('node:path');

function validateModelAsset(file, status = 400) {
  if (!file) throw Object.assign(new Error('请上传 3D 模型文件'), { status });
  const extension = path.extname(file.originalname).toLowerCase();
  try {
    const { buffer } = file;
    let json;
    if (extension === '.glb') {
      if (buffer.length < 20 || buffer.toString('ascii', 0, 4) !== 'glTF'
        || buffer.readUInt32LE(4) !== 2 || buffer.readUInt32LE(8) !== buffer.length
        || buffer.toString('ascii', 16, 20) !== 'JSON') throw new Error();
      const end = 20 + buffer.readUInt32LE(12);
      if (end > buffer.length) throw new Error();
      json = JSON.parse(buffer.toString('utf8', 20, end));
    } else if (extension === '.gltf') {
      json = JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/, ''));
    } else {
      throw new Error();
    }
    const scene = json.scenes?.[json.scene ?? 0];
    if (json.asset?.version !== '2.0' || !scene?.nodes?.some((index) => json.nodes?.[index])
      || !json.nodes.some(({ mesh }) => json.meshes?.[mesh]?.primitives?.some(({ attributes }) =>
        json.accessors?.[attributes?.POSITION]?.count > 0))
      || [...(json.buffers || []), ...(json.images || [])].some(({ uri }) => uri !== undefined
        && (typeof uri !== 'string' || !uri.startsWith('data:')))) throw new Error();
    return extension;
  } catch {
    throw Object.assign(new Error('请使用包含场景和网格的 GLB 2.0 或内嵌资源的 glTF 2.0 单文件'), { status });
  }
}

module.exports = { validateModelAsset };
