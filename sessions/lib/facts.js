'use strict';
// The facts behind a done: PR state from gh and task state from Wiboor. Async and cached; a failure is no fact.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { ciOf } = require('./ci');

const PR_TTL = 3 * 60 * 1000;
const TASK_TTL = 3 * 60 * 1000;
const FETCH_TIMEOUT = 8000;

/** The Wiboor key file, the same one the wiboor skills use (WIBOOR_CONFIG overrides it). */
const wiboorConfigPath = () => process.env.WIBOOR_CONFIG || path.join(os.homedir(), '.config', 'wiboor', 'config.json');

function readWiboor(file) {
  try {
    const c = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!c.apiKey) return null;
    return {
      base: String(c.baseUrl || 'https://api.azzimuti.com.br/v1').replace(/\/$/, ''),
      header: c.authHeader || 'Authorization',
      value: `${c.authScheme === undefined ? 'Bearer ' : c.authScheme}${c.apiKey}`,
    };
  } catch {
    return null;
  }
}

async function fetchJson(url, headers) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(FETCH_TIMEOUT) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** A value per key, fetched at most once per [ttl]; concurrent asks share the same promise. */
function cached(ttl, load, now) {
  const memo = new Map();
  return (key) => {
    const was = memo.get(key);
    if (was && now() - was.at < ttl) return was.value;
    const value = load(key).catch(() => null);
    memo.set(key, { at: now(), value });
    return value;
  };
}

/** [exec](cmd, args) resolves { code, stdout }; [fetcher](url, headers) resolves JSON. */
function facts({ exec, fetcher = fetchJson, wiboor = () => readWiboor(wiboorConfigPath()), now = Date.now } = {}) {
  /** { state: OPEN | MERGED | CLOSED, ci: ok | running | failed | none, head: its branch, mergedAt: ms } of the PR [url]. */
  const pr = cached(
    PR_TTL,
    async (url) => {
      const r = await exec('gh', ['pr', 'view', url, '--json', 'state,mergedAt,statusCheckRollup,headRefName']);
      if (r.code !== 0) return null;
      const j = JSON.parse(r.stdout);
      if (!j.state) return null;
      const mergedAt = Date.parse(j.mergedAt);
      return {
        state: String(j.state).toUpperCase(),
        ci: ciOf(j.statusCheckRollup),
        ...(j.headRefName ? { head: String(j.headRefName) } : {}),
        ...(Number.isFinite(mergedAt) ? { mergedAt } : {}),
      };
    },
    now,
  );

  /** { state, ref, finishedAt: ms } of the Wiboor task [ref] (TASK#123, or #123 when the type is unknown), or null. */
  const taskInfo = cached(
    TASK_TTL,
    async (ref) => {
      const auth = wiboor();
      if (!auth) return null;
      const [type, number] = ref.split('#');
      const j = await fetcher(`${auth.base}/tasks?search=${encodeURIComponent(number)}&count=50`, { [auth.header]: auth.value });
      const list = Array.isArray(j) ? j : (j && j.data) || [];
      const hit = list.find((t) => String(t.taskNumber) === number && (!type || !t.type || String(t.type).toUpperCase() === type));
      const state = hit ? String(hit.status || '').toUpperCase() : '';
      if (!state) return null;
      const finishedAt = Date.parse(hit.finishedAt);
      const named = `${String(hit.type || type || 'TASK').toUpperCase()}#${number}`;
      return { state, ref: named, ...(Number.isFinite(finishedAt) ? { finishedAt } : {}) };
    },
    now,
  );
  return { pr, taskInfo };
}

module.exports = { facts, readWiboor, wiboorConfigPath };
