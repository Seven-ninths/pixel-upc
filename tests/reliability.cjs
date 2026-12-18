'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../lecture-content.js');
require('../student.js');
require('../collision.js');
require('../navigation.js');
require('../campus.js');
require('../campus-details.js');
require('../campus-view.js');
const { create } = window.PixelStudentGame;

test('存储空间不足只告警一次，恢复后可写入最新进度', () => {
  let full = true, data;
  const storage = {
    getItem: () => data,
    setItem(_, value) {
      if (full) throw new DOMException('full', 'QuotaExceededError');
      data = value;
    },
  };
  const events = [];
  const game = create({ storage, onSaveStatus: e => events.push(e) });
  assert.equal(game.save(), false);
  game.sync(528);
  assert.deepEqual(events, ['quota']);
  full = false;
  assert.equal(game.save(), true);
  assert.deepEqual(events, ['quota', null]);
  assert.equal(create({ storage }).state.absoluteMinute, 528);
});

test('已有档案损坏、版本不支持或暂时读不出来时不覆盖原档', () => {
  let writes = 0;
  for (const raw of ['{', '{"version":9}', 'null', 'denied']) {
    let value = raw;
    const storage = {
      getItem() {
        if (value === 'denied') throw Error('access denied');
        return value;
      },
      setItem() { writes++; },
    };
    const game = create({ storage });
    assert.equal(game.save(), false);
    value = '{"version":2,"state":{"absoluteMinute":600}}';
    assert.equal(game.save(), false);
  }
  assert.equal(writes, 0);
});

test('临时禁用存储后恢复，允许重试空档位', () => {
  const options = { storage: null };
  const game = create(options);
  assert.equal(game.save(), false);
  let saved;
  options.storage = { getItem: () => null, setItem: (_, raw) => { saved = raw; } };
  assert.equal(game.save(), true);
  assert.equal(JSON.parse(saved).version, 2);
});

test('跨网格的边界、碰撞半径和重叠区域保留原判定顺序', () => {
  const rect = (x,y,w,h) => [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
  const world = {
    geo: { unitsPerMeter: 1 }, boundary: rect(-100,-100,200,200),
    buildings: [{ name: '教学楼', points: rect(-24,-24,48,48) }],
    areas: [{ name: '水池', kind: 'water', points: rect(20,20,15,15) }],
  };
  const { collisionAt, inCampus } = window.PixelCollision.create(world, 1);
  assert.equal(inCampus(-100, 0), true);
  assert.equal(inCampus(100, 0), false);
  assert.equal(collisionAt(-25,0), null);
  assert.equal(collisionAt(-24.99,0).name, '教学楼');
  assert.equal(collisionAt(0,24.99).name, '教学楼');
  assert.equal(collisionAt(21,21).name, '教学楼');
  assert.equal(collisionAt(34,34).name, '水池');
  assert.equal(collisionAt(-24.8,-24.8), null);
});

test('南门到南教楼、图书馆和食堂可导航，途经点不碰撞', () => {
  const world = window.PixelCampusView;
  const { collisionAt } = window.PixelCollision.create(world, 1.1 * world.geo.unitsPerMeter);
  const nav = window.PixelNavigation.build(world, (x, y) => Boolean(collisionAt(x,y)));
  for (const name of ['南教楼', '图书馆总馆', '唐岛湾餐厅']) {
    const target = world.labels.find(item => item.name === name);
    const route = nav.route(world.spawn, target);
    assert.ok(route?.length > 1, name);
    for (const p of route) assert.equal(collisionAt(p.x, p.y), null, name);
    assert.deepEqual(route.at(-1), nav.landing(target));
  }
});
