const { Agent } = require('undici');

const dispatcher = new Agent();

function localOllamaUrl(base, endpoint) {
  const host = new URL(base);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host.hostname)
    || !['http:', 'https:'].includes(host.protocol) || host.username || host.password) {
    throw new Error('Ollama 必须使用本机地址');
  }
  return new URL(endpoint, host);
}

function postOllama(url, data, signal) {
  return fetch(url, {
    method: 'POST', redirect: 'error', dispatcher, signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

module.exports = { localOllamaUrl, postOllama };
