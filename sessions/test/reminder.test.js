'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const reminder = require('../lib/reminder');

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sessions-reminder-')), '.claude', 'settings.json');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const MARK = 'test:mark';
const hook = (command) => ({ event: 'SessionStart', matcher: 'resume', command: `${command} # ${MARK}`, mark: MARK });
const ours = (s) => s.hooks.SessionStart.flatMap((g) => g.hooks).filter((h) => h.command.includes(MARK));

test('installs once next to the hooks already there, keeping every other setting', () => {
  const file = tmpFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const before = { model: 'opus', hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'bash nudge.sh' }] }], Stop: [] } };
  fs.writeFileSync(file, JSON.stringify(before));
  assert.equal(reminder.installHook(file, hook('echo a')), 'installed');
  assert.equal(reminder.installHook(file, hook('echo a')), 'present');
  const after = read(file);
  assert.equal(after.model, 'opus');
  assert.deepEqual(after.hooks.Stop, []);
  assert.equal(after.hooks.SessionStart[0].hooks[0].command, 'bash nudge.sh');
  assert.equal(ours(after).length, 1);
});

test('creates the file when there is none, rewrites an older hook in place, never touches a file that is not JSON', () => {
  const file = tmpFile();
  assert.equal(reminder.installHook(file, hook('echo old')), 'installed');
  assert.equal(reminder.installHook(file, hook('echo new')), 'updated');
  assert.deepEqual(
    ours(read(file)).map((h) => h.command),
    [`echo new # ${MARK}`],
  );
  fs.writeFileSync(file, '{ "hooks": ');
  assert.equal(reminder.installHook(file, hook('echo new')), 'unreadable');
  assert.equal(fs.readFileSync(file, 'utf8'), '{ "hooks": ');
});

test('a symlinked settings file stays a link, and its mode is kept', () => {
  const file = tmpFile();
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, 'dotfiles-settings.json');
  fs.writeFileSync(target, '{}', { mode: 0o600 });
  fs.chmodSync(target, 0o600);
  fs.symlinkSync(target, file);
  assert.equal(reminder.installHook(file, hook('echo a')), 'installed');
  assert.ok(fs.lstatSync(file).isSymbolicLink());
  assert.equal(ours(read(target)).length, 1);
  assert.equal(fs.statSync(target).mode & 0o777, 0o600);
});

test('the 3.x pedidos reminder is taken out, its empty group with it, and every other hook stays', () => {
  const file = tmpFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const pedidos = { type: 'command', command: `echo '[pedidos] register' # ${reminder.PEDIDOS_MARK}`, timeout: 5 };
  const mine = { hooks: [{ type: 'command', command: 'bash mine.sh' }] };
  fs.writeFileSync(file, JSON.stringify({ model: 'opus', hooks: { UserPromptSubmit: [mine, { hooks: [pedidos] }], Stop: [mine] } }));
  assert.equal(reminder.removePedidos(file), 'removed');
  const after = read(file);
  assert.deepEqual(after.hooks.UserPromptSubmit, [mine]);
  assert.deepEqual(after.hooks.Stop, [mine]);
  assert.equal(after.model, 'opus');
  assert.equal(reminder.removePedidos(file), 'absent');

  fs.writeFileSync(file, JSON.stringify({ hooks: { UserPromptSubmit: [{ hooks: [pedidos] }] } }));
  assert.equal(reminder.removePedidos(file), 'removed');
  assert.equal(read(file).hooks.UserPromptSubmit, undefined);
  assert.equal(reminder.removePedidos(tmpFile()), 'absent', 'no settings file');
});

test('the settings file follows CLAUDE_CONFIG_DIR', () => {
  assert.equal(reminder.settingsPath({ CLAUDE_CONFIG_DIR: '/c' }, '/h'), '/c/settings.json');
  assert.equal(reminder.settingsPath({}, '/h'), '/h/.claude/settings.json');
});
