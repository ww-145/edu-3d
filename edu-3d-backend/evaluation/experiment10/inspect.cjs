const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../../..');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const pattern = '(github_pat_[A-Za-z0-9_]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{24,}|(AKIA|ASIA)[A-Z0-9]{16}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|[a-z]+://[^/[:space:]:]+:[^/[:space:]@]+@)';
const localPattern = new RegExp(pattern.replaceAll('[:space:]', '\\s'));

function gitCandidates(...args) {
  try {
    return git('grep', '-IlE', '-e', pattern, ...args).trim().split(/\r?\n/).filter(Boolean);
  } catch (error) {
    if (error.status === 1) return [];
    throw error;
  }
}

function builtCandidates(directory) {
  return fs.readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && /\.(js|css|html|json|map)$/i.test(entry.name))
    .map(entry => path.join(entry.parentPath, entry.name))
    .filter(filename => localPattern.test(fs.readFileSync(filename, 'utf8')))
    .map(filename => path.relative(directory, filename));
}

const files = git('ls-files', '-z').split('\0').filter(Boolean);
const revisions = git('rev-list', '--all').trim().split(/\r?\n/).filter(Boolean);
const directories = process.argv.slice(2).map(directory => path.resolve(directory));
console.log(JSON.stringify({
  trackedFiles: files.length,
  privateEnvTracked: files.filter(file => /(^|\/)\.env(?:$|\.)/.test(file) && !file.endsWith('.env.example')),
  sourceCandidates: gitCandidates('--untracked', '--exclude-standard'),
  reviewedRevisions: revisions.length,
  historyCandidates: revisions.flatMap(revision => gitCandidates(revision)),
  builds: directories.map(directory => ({ directory: path.basename(directory), candidates: builtCandidates(directory) })),
}, null, 2));
