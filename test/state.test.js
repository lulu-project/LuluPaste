'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { State, reorderSubset, findVariables, fillVariables } = require('../src/main/state');

function fresh(now = () => 1000) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lulu-'));
  return new State({ userDir: dir, now });
}
const text = (t) => ({ kind: 'text', text: t, key: 't:' + t });
const ids = (s) => s.basket.items.map((x) => x.text);

test('처음 켜면 예시 보관함이 생기고, 다시 켜도 그대로다', () => {
  const s = fresh();
  assert.ok(s.library.items.length >= 2);
  const again = new State({ userDir: s.userDir });
  assert.deepStrictEqual(again.library, s.library);
});

test('복사한 순서대로 쌓이고, 같은 걸 또 담으면 맨 뒤로 옮겨진다', () => {
  const s = fresh();
  s.basketAdd(text('a'));
  s.basketAdd(text('b'));
  s.basketAdd(text('c'));
  s.basketAdd(text('a'));
  assert.deepStrictEqual(ids(s), ['b', 'c', 'a']);
  assert.strictEqual(s.basket.items.length, 3);
});

test('다음 거 붙여넣기는 ✓ 안 된 첫 항목을 고른다', () => {
  const s = fresh();
  ['a', 'b', 'c'].forEach((t) => s.basketAdd(text(t)));
  s.basketSetDone(s.basket.items[0].id, true);
  assert.strictEqual(s.nextPending().text, 'b');
});

test('✓ 항목을 안 쓴 항목 아래로 옮기면 다시 차례에 들어간다', () => {
  const s = fresh();
  ['a', 'b', 'c'].forEach((t) => s.basketAdd(text(t)));
  const [a, b, c] = s.basket.items;
  s.basketSetDone(a.id, true);
  s.basketReorder([b.id, a.id, c.id]);
  assert.deepStrictEqual(ids(s), ['b', 'a', 'c']);
  assert.strictEqual(s.basketItem(a.id).done, false);
  assert.strictEqual(s.nextPending().text, 'b');
});

test('위로/아래로/맨 위/다음 차례로 옮기기', () => {
  const s = fresh();
  ['a', 'b', 'c', 'd'].forEach((t) => s.basketAdd(text(t)));
  const id = (t) => s.basket.items.find((x) => x.text === t).id;
  s.basketMove([id('c')], 'up');
  assert.deepStrictEqual(ids(s), ['a', 'c', 'b', 'd']);
  s.basketMove([id('a')], 'down');
  assert.deepStrictEqual(ids(s), ['c', 'a', 'b', 'd']);
  s.basketMove([id('d')], 'top');
  assert.deepStrictEqual(ids(s), ['d', 'c', 'a', 'b']);
  s.basketSetDone(id('d'), true);
  s.basketMove([id('b')], 'next');
  assert.deepStrictEqual(ids(s), ['d', 'b', 'c', 'a']);
  assert.strictEqual(s.nextPending().text, 'b');
});

test('삭제, 전체 비우기, ✓만 비우기, 되돌리기', () => {
  const s = fresh();
  ['a', 'b', 'c'].forEach((t) => s.basketAdd(text(t)));
  s.basketSetDone(s.basket.items[0].id, true);
  assert.strictEqual(s.basketClearDone(), 1);
  assert.deepStrictEqual(ids(s), ['b', 'c']);
  assert.strictEqual(s.basketRemove([s.basket.items[0].id]), 1);
  assert.deepStrictEqual(ids(s), ['c']);
  assert.strictEqual(s.basketClear(), 1);
  assert.deepStrictEqual(ids(s), []);
  s.undo();
  assert.deepStrictEqual(ids(s), ['c']);
  s.undo();
  assert.deepStrictEqual(ids(s), ['b', 'c']);
  s.undo();
  assert.deepStrictEqual(ids(s), ['a', 'b', 'c']);
  assert.strictEqual(s.undo(), false);
});

test('정해진 날짜가 지난 바구니 항목은 지워진다', () => {
  let t = 0;
  const s = fresh(() => t);
  s.basketAdd(text('old'));
  t = 6 * 86400000;
  s.basketAdd(text('new'));
  t = 8 * 86400000;
  assert.strictEqual(s.expireBasket(), 1);
  assert.deepStrictEqual(ids(s), ['new']);
  s.setSettings({ basketDays: 0 });
  t = 999 * 86400000;
  assert.strictEqual(s.expireBasket(), 0);
});

test('되돌리기에 남은 그림은 지우지 않고, 아무 데도 없는 그림만 지운다', () => {
  const s = fresh();
  fs.writeFileSync(path.join(s.filesDir, 'keep.png'), 'x');
  fs.writeFileSync(path.join(s.filesDir, 'undo.png'), 'x');
  fs.writeFileSync(path.join(s.filesDir, 'orphan.png'), 'x');
  s.basketAdd({ kind: 'image', image: 'keep.png', key: 'i:1' });
  const u = s.basketAdd({ kind: 'image', image: 'undo.png', key: 'i:2' });
  s.basketRemove([u.id]);
  assert.strictEqual(s.cleanOrphanFiles(), 1);
  assert.deepStrictEqual(fs.readdirSync(s.filesDir).sort(), ['keep.png', 'undo.png']);
});

test('보관함: 저장, 수정, 고정, 카테고리, 삭제 후 되돌리기', () => {
  const s = fresh();
  s.libClear();
  const c = s.catAdd('메일');
  const it = s.libSave({ body: '첫 줄이 제목\n본문', cat: c.id });
  assert.strictEqual(it.title, '첫 줄이 제목');
  s.libSave({ id: it.id, title: '새 제목', body: '바뀐 본문', cat: null });
  assert.strictEqual(s.libItem(it.id).title, '새 제목');
  s.libTogglePin(it.id);
  assert.strictEqual(s.libItem(it.id).pinned, true);
  s.libSetCat([it.id], c.id);
  s.catRemove(c.id);
  assert.strictEqual(s.libItem(it.id).cat, null);
  s.libRemove([it.id]);
  assert.strictEqual(s.library.items.length, 0);
  s.undo();
  assert.strictEqual(s.library.items.length, 1);
  assert.strictEqual(s.libSave({ body: '   ' }), null);
});

test('걸러진 목록에서 순서를 바꿔도 나머지 자리는 그대로다', () => {
  const list = ['a', 'B', 'c', 'D', 'e'].map((id) => ({ id }));
  const out = reorderSubset(list, ['D', 'B']).map((x) => x.id);
  assert.deepStrictEqual(out, ['a', 'D', 'c', 'B', 'e']);
});

test('보관함 폴더를 바꾸면 그 폴더에 저장되고, 있던 보관함은 불러온다', () => {
  const s = fresh();
  const shared = fs.mkdtempSync(path.join(os.tmpdir(), 'lulu-shared-'));
  s.setLibraryDir(shared);
  assert.ok(fs.existsSync(path.join(shared, 'lulupaste-library.json')));
  s.libSave({ body: '공유 프롬프트' });

  const other = fresh();
  other.setLibraryDir(shared);
  assert.ok(other.library.items.some((x) => x.body === '공유 프롬프트'));
});

test('다른 컴퓨터가 보관함 파일을 고치면 다시 읽는다', () => {
  const s = fresh();
  const file = s.libraryPath();
  const lib = JSON.parse(fs.readFileSync(file, 'utf8'));
  lib.items.push({ id: 'x', title: '밖에서', body: '추가됨', cat: null });
  fs.writeFileSync(file, JSON.stringify(lib));
  const future = new Date(Date.now() + 5000);
  fs.utimesSync(file, future, future);
  assert.strictEqual(s.reloadLibraryIfChanged(), true);
  assert.ok(s.libItem('x'));
});

test('빈칸 찾기와 채우기', () => {
  const body = '{기관명}에 보내는 {날짜} 메일. 다시 {기관명}';
  assert.deepStrictEqual(findVariables(body), ['기관명', '날짜']);
  assert.strictEqual(fillVariables(body, { 기관명: '룰루', 날짜: '' }), '룰루에 보내는 {날짜} 메일. 다시 룰루');
});
