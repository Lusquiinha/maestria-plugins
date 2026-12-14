'use strict';
// The command hooks the plugin keeps in the user's Claude Code settings (ADR-0010): the hooks Maestria injects are http
// hooks whose answer the plugins never write. Since 4.0 only the manager's guide on SessionStart (ADR-0007); the 3.x
// pedidos reminder on UserPromptSubmit is taken out at start (ADR-0014).

const fs = require('fs');
const os = require('os');
const path = require('path');

/** The mark of the 3.x pedidos reminder, removed at start. */
const PEDIDOS_MARK = 'maestria.sessions:pedidos';

/** The user's Claude Code settings, under CLAUDE_CONFIG_DIR when Claude Code is told to use another folder. */
const settingsPath = (env = process.env, home = os.homedir()) => path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'settings.json');

/** The file a symlinked settings.json points to: the link (a dotfiles repo) stays a link. */
const realOf = (file) => {
  try {
    return fs.realpathSync(file);
  } catch {
    return file;
  }
};

const modeOf = (file) => {
  try {
    return fs.statSync(file).mode & 0o777;
  } catch {
    return 0o644;
  }
};

const marked = (mark) => (h) => h && typeof h.command === 'string' && h.command.includes(mark);

/**
 * Puts the command hook marked [mark] on [event] (with [matcher], if any) in [file] once, or rewrites an older version
 * of it, keeping every other setting. Resolves 'installed', 'updated', 'present' or 'unreadable' (a settings file that
 * is not JSON is never touched).
 */
function installHook(file, { event, command, mark, matcher }) {
  let settings = {};
  try {
    settings = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') return 'unreadable';
  }
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return 'unreadable';
  const hooks = settings.hooks && typeof settings.hooks === 'object' ? settings.hooks : (settings.hooks = {});
  const groups = Array.isArray(hooks[event]) ? hooks[event] : (hooks[event] = []);
  const ours = marked(mark);
  const group = groups.find((g) => g && Array.isArray(g.hooks) && g.hooks.some(ours));
  const hook = group && group.hooks.find(ours);
  if (hook && hook.command === command && group.matcher === matcher) return 'present';
  if (hook) {
    hook.command = command;
    if (matcher) group.matcher = matcher;
    else delete group.matcher;
  } else groups.push({ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command, timeout: 5 }] });
  write(file, settings);
  return hook ? 'updated' : 'installed';
}

/** Writes [settings] over the file [file] points to, atomically and with its mode. */
function write(file, settings) {
  const real = realOf(file);
  fs.mkdirSync(path.dirname(real), { recursive: true });
  const tmp = `${real}.maestria-tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}\n`, { mode: modeOf(real) });
  fs.chmodSync(tmp, modeOf(real));
  fs.renameSync(tmp, real);
}

/** Takes the command hooks marked [mark] out of [event] in [file], dropping a group left empty. Resolves 'removed' or 'absent'. */
function removeHook(file, { event, mark }) {
  let settings;
  try {
    settings = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return 'absent';
  }
  const groups = settings && settings.hooks && Array.isArray(settings.hooks[event]) ? settings.hooks[event] : null;
  const ours = marked(mark);
  if (!groups || !groups.some((g) => g && Array.isArray(g.hooks) && g.hooks.some(ours))) return 'absent';
  const kept = groups
    .map((g) => (g && Array.isArray(g.hooks) ? { ...g, hooks: g.hooks.filter((h) => !ours(h)) } : g))
    .filter((g) => !g || !Array.isArray(g.hooks) || g.hooks.length);
  if (kept.length) settings.hooks[event] = kept;
  else delete settings.hooks[event];
  write(file, settings);
  return 'removed';
}

/** The 3.x pedidos reminder on UserPromptSubmit, taken out. */
const removePedidos = (file = settingsPath()) => removeHook(file, { event: 'UserPromptSubmit', mark: PEDIDOS_MARK });

module.exports = { installHook, removeHook, removePedidos, settingsPath, PEDIDOS_MARK };
