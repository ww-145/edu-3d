const { EnvHttpProxyAgent } = require('undici');

// Search terms are drawn from the modeling vocabulary so that the provider
// receives the topic, without needing the student's full question.
const topics = [
  ['三维建模', '3D modeling', /三[维維]建模|3d\s*建模|3d\s*model(?:ing|ling)|three.dimension(?:al)?\s*model/i],
  ['多边形网格', 'polygon mesh', /多[边邊]形|[网網]格|polygon(?:al)? mesh|mesh topology|拓扑/i],
  ['Blender', 'Blender', /\bblender\b/i],
  ['Autodesk Maya', 'Autodesk Maya', /\b(?:autodesk\s+)?maya\b/i],
  ['SketchUp', 'SketchUp', /\bsketchup\b/i],
  ['3ds Max', 'Autodesk 3ds Max', /\b3ds\s*max\b/i],
  ['三维渲染', '3D rendering', /三[维維][渲算][染圖]|渲染|光照|\b3d rendering\b|\brendering\b/i],
  ['基于物理的渲染', 'physically based rendering', /物理[的式]?[渲算][染圖]|\bpbr\b|physically.based rendering/i],
  ['纹理映射', 'texture mapping', /[纹紋]理|贴图|貼圖|\btexture mapping\b|\buv\b/i],
  ['三角网格', 'triangle mesh', /三角面|三角[网網]格|四边面|triangle mesh/i],
  ['细分曲面', 'subdivision surface', /[细細]分曲面|subdivision surface/i],
  ['倒角', 'bevel', /倒角|\bbevel(?:ing|ling)?\b/i],
  ['构造实体几何', 'constructive solid geometry', /布[尔爾][运運]算|布[尔爾]建模|constructive solid geometry|boolean modeling/i],
  ['法线贴图', 'normal mapping', /法[线線]|normal mapping|surface normal/i],
  ['光线追踪', 'ray tracing', /光[线線]追[踪蹤]|ray tracing/i],
  ['三维扫描', '3D scanning', /三[维維][扫掃]描|3d\s*(?:[扫掃]描|scanning)/i],
  ['3D 打印', '3D printing', /3d\s*(?:打印|列印|print(?:ing)?)|三[维維][打列]印|增材[制製]造|additive manufacturing/i],
  ['熔融沉积成型', 'fused filament fabrication', /熔融沉[积積]|\b(?:fdm|fff)\b|fused (?:deposition modeling|filament fabrication)/i],
  ['立体光刻', 'stereolithography', /光固化|立[体體]光刻|\bsla\b|stereolithography/i],
  ['选择性激光烧结', 'selective laser sintering', /激光[烧燒][结結]|\bsls\b|selective laser sintering/i],
  ['切片软件', 'slicer 3D printing', /切片[软軟]件|3d.{0,8}切片|\bslicer\b/i],
  ['glTF', 'glTF', /\b(?:gltf|glb)\b/i],
  ['Wavefront OBJ', 'Wavefront OBJ', /\bobj\b|wavefront/i],
  ['STL 文件格式', 'STL file format', /\bstl\b/i],
  ['FBX', 'FBX', /\bfbx\b/i],
];
const generalTopics = new Set(['三维建模', '三维渲染', '3D 打印']);
let wikiDispatcher;

function requestWiki(url, options) {
  // Use the environment proxy only for the web-search client's requests.
  if (!(process.env.https_proxy || process.env.HTTPS_PROXY || process.env.http_proxy || process.env.HTTP_PROXY)) {
    return fetch(url, options);
  }
  wikiDispatcher ||= new EnvHttpProxyAgent();
  return fetch(url, { ...options, dispatcher: wikiDispatcher });
}

function toText(value, limit) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, entity => ({
    '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'", '&nbsp;': ' ',
  })[entity]).replace(/\s+/g, ' ').trim().slice(0, limit);
}

async function searchWiki(language, topic, request, signal) {
  const origin = `https://${language}.wikipedia.org`;
  const endpoint = new URL('/w/rest.php/v1/search/page', origin);
  endpoint.searchParams.set('q', topic[language === 'zh' ? 0 : 1]);
  endpoint.searchParams.set('limit', '6');
  const response = await request(endpoint, {
    signal,
    redirect: 'error',
    headers: { Accept: 'application/json', 'User-Agent': 'Edu3D/1.0 (https://github.com/ww-145/edu-3d)' },
  });
  if (!response.ok) throw new Error(`Wikipedia search HTTP ${response.status}`);
  const { pages } = await response.json();
  if (!Array.isArray(pages)) throw new Error('Invalid Wikipedia search response');
  for (const page of pages) {
    const title = toText(page?.title, 200);
    const excerpt = toText(page?.excerpt, 400);
    const description = toText(page?.description, 160);
    if (!Number.isSafeInteger(page?.id) || page.id <= 0 || !title || excerpt.length < 24
      || typeof page.key !== 'string' || !page.key || page.key.length > 120
      || !topic[2].test(`${title} ${description}`)) continue;
    const article = new URL('/wiki/' + encodeURIComponent(page.key), origin);
    if (!article.pathname.startsWith('/wiki/') || article.href.length > 1024) continue;
    return { id: `W${language}-${page.id}`, title, text: excerpt, source: '维基百科', url: article.href };
  }
  return null;
}

async function searchModelingWeb(question, { signal, request = requestWiki } = {}) {
  const matches = topics.filter(([, , pattern]) => pattern.test(question))
    .sort(([first], [second]) => Number(generalTopics.has(first)) - Number(generalTopics.has(second)))
    .slice(0, 2);
  if (!matches.length) return { status: 'unsupported', sources: [] };

  const deadline = AbortSignal.timeout(6500);
  const searchSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  const languages = /\p{Script=Han}/u.test(question) ? ['zh', 'en'] : ['en'];
  const grouped = await Promise.all(matches.map(topic => Promise.allSettled(languages.map(language =>
    searchWiki(language, topic, request, searchSignal)
  ))));
  signal?.throwIfAborted();
  const matchesByTopic = grouped.map(results => results.find(result => result.status === 'fulfilled' && result.value)?.value)
    .filter(Boolean);
  const sources = [...new Map(matchesByTopic.map(source => [source.id, source])).values()];
  const status = sources.length ? 'found' : grouped.flat().every(result => result.status === 'rejected') ? 'unavailable' : 'empty';
  return { status, sources };
}

module.exports = { searchModelingWeb };
