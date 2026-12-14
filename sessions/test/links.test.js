'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { Links, tinted, bare } = require('../lib/links');

test('tinted troca a cor e o papel da frente em vez de empilhar', () => {
  assert.equal(tinted('a', 'red'), '● [S] a');
  assert.equal(tinted('a', 'red', true), '● [G] a');
  assert.equal(tinted('▲ [G] a', 'red'), '● [S] a');
  assert.equal(tinted('▲▲ a', 'red', true), '● [G] a');
  assert.equal(bare('🟩  b'), 'b');
  assert.equal(bare('[G] solta'), '[G] solta');
});

test('reconcile segue o sessionId quando o tabId muda e esquece o que sumiu há dias', () => {
  let now = 0;
  const l = new Links({}, () => now);
  const root = l.add({ tabId: 't1', name: 'g', manager: true });
  const child = l.add({ tabId: 't2', parent: root, name: 'c' });
  const gone = l.add({ tabId: 't3', parent: child, name: 'x' });
  l.reconcile([
    { id: 't1', sessionId: 's1' },
    { id: 't2', sessionId: 's2' },
  ]);
  assert.equal(l.nodes[root].sessionId, 's1');
  now = 1000;
  l.reconcile([
    { id: 'novo1', sessionId: 's1' },
    { id: 'novo2', sessionId: 's2' },
  ]);
  assert.equal(l.nodes[root].tabId, 'novo1');
  assert.equal(l.nodes[child].tabId, 'novo2');
  assert.ok(l.nodes[gone]);
  now = 4 * 24 * 3600 * 1000;
  l.reconcile([
    { id: 'novo1', sessionId: 's1' },
    { id: 'novo2', sessionId: 's2' },
  ]);
  assert.equal(l.nodes[gone], undefined);
});

test('a closed tab is forgotten after three days, whatever it was; an empty list forgets nothing', () => {
  let now = 0;
  const l = new Links({}, () => now);
  const root = l.add({ tabId: 't1', name: 'g', manager: true });
  const gone = l.add({ tabId: 't2', parent: root, name: 'd' });
  const live = [{ id: 't1', sessionId: 's1' }];
  now = 25 * 3600 * 1000;
  l.reconcile(live);
  assert.ok(l.nodes[gone], 'one day is not enough');
  now = 4 * 24 * 3600 * 1000;
  assert.equal(l.reconcile([]), false);
  assert.ok(l.nodes[gone]);
  l.reconcile(live);
  assert.equal(l.nodes[gone], undefined);
  assert.ok(l.nodes[root]);
});

test('an older links.json loses the card, the notice queue, the relay fields, the turn and the held answers once', () => {
  const old = {
    v: 2,
    seq: 2,
    history: [{ id: 'h1' }],
    nodes: {
      n1: { tabId: 'g', name: 'g', manager: true, color: 'red', events: [{ kind: 'turn' }], relayedAt: 5, inbox: [{ text: 'x' }] },
      n2: {
        tabId: 'a',
        parent: 'n1',
        name: 'a',
        color: 'red',
        busy: true,
        busyAt: 4,
        pending: [{ text: 'held' }],
        card: { state: 'done' },
        seenPrs: ['u'],
        interruptedAt: 3,
        asking: { at: 1, text: 'q' },
      },
    },
  };
  const l = new Links(old);
  assert.equal(l.migrated, true);
  assert.deepEqual(l.nodes.n1, { tabId: 'g', name: 'g', manager: true, color: 'red' });
  assert.deepEqual(l.nodes.n2, { tabId: 'a', parent: 'n1', name: 'a', color: 'red', asking: { at: 1, text: 'q' } });
  const saved = JSON.parse(JSON.stringify(l.toJSON()));
  assert.equal(saved.v, 3);
  assert.equal(saved.history, undefined);
  assert.equal(new Links(saved).migrated, false);
  assert.equal(new Links({ nodes: { n1: { tabId: 'g' } } }).migrated, false, 'nothing to drop');
});

test('depois do /clear a aba ganha outro sessionId e o nó segue a aba; se a conversa antiga está noutra aba, o nó vai com ela', () => {
  let now = 0;
  const l = new Links({}, () => now);
  const k = l.add({ tabId: 't1', name: 'g' });
  const other = l.add({ tabId: 't9', name: 'o' });
  l.reconcile([
    { id: 't1', sessionId: 's1', cwd: '/r' },
    { id: 't9', sessionId: 's9' },
  ]);
  now = 10;
  l.nodes[k].guided = true;
  l.reconcile([
    { id: 't1', sessionId: 's2', cwd: '/r' },
    { id: 't9', sessionId: 's9' },
  ]);
  assert.deepEqual([l.nodes[k].tabId, l.nodes[k].sessionId, l.nodes[k].seenAt, l.nodes[k].cwd], ['t1', 's2', 10, '/r']);
  assert.equal(l.nodes[k].guided, undefined, 'the cleared conversation gets the guide again');
  l.reconcile([
    { id: 't1', sessionId: 's9' },
    { id: 't2', sessionId: 's2' },
  ]);
  assert.equal(l.nodes[k].tabId, 't2');
  assert.equal(l.nodes[other].sessionId, 's9');
});

test('reconcile só pede pra salvar quando algo muda (ou o visto ficou velho), não a cada evento', () => {
  let now = 0;
  const l = new Links({}, () => now);
  l.add({ tabId: 't1', name: 'g' });
  assert.equal(l.reconcile([{ id: 't1', sessionId: 's1', cwd: '/r' }]), true);
  now = 1000;
  assert.equal(l.reconcile([{ id: 't1', sessionId: 's1', cwd: '/r' }]), false);
  now = 2 * 3600 * 1000;
  assert.equal(l.reconcile([{ id: 't1', sessionId: 's1', cwd: '/r' }]), true);
});

test('link move a subárvore pra cor do novo pai e recusa ciclo; promote dá cor nova; remove sobe os filhos', () => {
  const l = new Links({}, () => 0);
  const red = l.add({ tabId: 'a', name: 'r', manager: true });
  const blue = l.add({ tabId: 'b', name: 'b', manager: true });
  const kid = l.add({ tabId: 'k', parent: blue, name: 'k' });
  const grand = l.add({ tabId: 'g', parent: kid, name: 'g' });
  l.link('k', red);
  assert.equal(l.nodes[kid].parent, red);
  assert.equal(l.nodes[grand].color, 'red');
  assert.throws(() => l.link('a', grand), /ciclo/);
  l.promote(kid);
  assert.equal(l.nodes[kid].parent, null);
  assert.notEqual(l.nodes[kid].color, 'red');
  assert.equal(l.nodes[grand].color, l.nodes[kid].color);
  l.remove(kid);
  assert.equal(l.nodes[grand].parent, null);
  const fresh = l.link('novo', red, 'novo');
  assert.equal(l.nodes[fresh].color, 'red');
});

test('gerente leva [G] e sessão [S]; retitles só pede o que perdeu a marca e mantém o nome que a aba tem', () => {
  const l = new Links({}, () => 1);
  const g = l.add({ tabId: 'g', name: 'coord', manager: true });
  l.add({ tabId: 'a', parent: g, name: 'a' });
  l.add({ tabId: 'b', parent: g, name: 'b' });
  const mark = tinted('x', l.nodes[g].color).split(' ')[0];
  const sessions = [
    { id: 'g', title: `${mark} renomeado` },
    { id: 'a', title: `${mark} [S] a` },
    { id: 'b', title: 'b sem marca' },
  ];
  assert.deepEqual(l.retitles(sessions), [
    { tabId: 'g', title: `${mark} [G] renomeado` },
    { tabId: 'b', title: `${mark} [S] b sem marca` },
  ]);
  assert.equal(bare(`${mark}${mark} renomeado`), 'renomeado');
});

test('um título que é só a pasta (a aba retomada na mão) volta ao nome do nó, com a marca', () => {
  const l = new Links({}, () => 0);
  const g = l.add({ tabId: 't1', name: 'tarefas', manager: true });
  const mark = (name) => tinted(name, l.nodes[g].color, true);
  assert.deepEqual(
    l.retitles([
      { id: 't1', title: '~', cwd: '/home/u' },
      { id: 't2', title: 'x' },
    ]),
    [{ tabId: 't1', title: mark('tarefas') }],
  );
  assert.deepEqual(l.retitles([{ id: 't1', title: 'repo', cwd: '/srv/repo' }]), [{ tabId: 't1', title: mark('tarefas') }]);
  assert.deepEqual(l.retitles([{ id: 't1', title: 'outro nome', cwd: '/srv/repo' }]), [{ tabId: 't1', title: mark('outro nome') }]);
});

test('tints: a aba de um nó ganha a cor da Maestria mais próxima; Maestria sem tint e aba solta ficam de fora', () => {
  const l = new Links({}, () => 1);
  const g = l.add({ tabId: 'g', name: 'g', manager: true });
  l.paint(g, 'blue');
  l.add({ tabId: 'a', parent: g, name: 'a' });
  const sessions = [
    { id: 'g', title: 'g', tint: null },
    { id: 'a', title: 'a', tint: 'cyan' },
    { id: 'velha', title: 'x' },
    { id: 'solta', title: 's', tint: 'pink' },
    { id: 'z', title: 'z', exited: true, tint: null },
  ];
  assert.deepEqual(l.tints(sessions), [{ tabId: 'g', tint: 'cyan' }]);
  assert.deepEqual(l.tints([{ id: 'a', title: 'a' }]), []);
});
