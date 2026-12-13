'use strict';
// Run with node --test tests/missions.cjs. No browser or installed packages required.
const { test } = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../lecture-content.js');
require('../student.js');
require('../missions.js');
const { create, calendar } = window.PixelStudentGame;
const { plan } = window.PixelMissions;
function newGame() {
  let data;
  const storage = { getItem: () => data, setItem: (_, value) => { data = value; } };
  const load = () => create({ storage });
  return { s:load(), load, storage };
}
function ok(result) { assert.ok(result.ok, result.message); }

test('按选课安排下一站，错过课程或资源不足时不强制卡住', () => {
  const { s } = newGame();
  assert.equal(plan(s).current.place, '南教楼');
  ok(s.setEnrollment(['energy','programming']));
  assert.equal(plan(s).current.place, '讲堂群');
  s.sync(641);
  assert.equal(plan(s).tasks[0].missed, true);
  assert.equal(plan(s).current.type, 'meal');
  s.sync(830);
  assert.equal(plan(s).current.place, '工科楼A');
  s.sync(890);
  s.state.life.allowance = 0;
  s.state.life.energy = 2;
  assert.equal(plan(s).current.type, 'dorm');
  assert.equal(plan(s).ready, false);
});

test('旧档、点名和选择能重载，不能重复领取奖励', () => {
  const { s, load, storage } = newGame();
  s.save();
  const old = JSON.parse(storage.getItem());
  delete old.state.campusLog;
  storage.setItem('',JSON.stringify(old));
  const game = load();
  game.sync(530);
  ok(game.startClass(plan(game).current.id));
  game.answerRollCall();
  ok(game.chooseMoment('help'));
  const back = load();
  assert.equal(plan(back).log.call, '0:math');
  assert.equal(plan(back).log.choice, 'help');
  assert.equal(plan(back).current.playing, true);
  assert.equal(back.chooseMoment('focus').ok, false);
  ok(back.finishClass('learn'));
  assert.equal(plan(back).current.place,'讲堂群');
});

test('课外任务允许替代选项，凌晨回寝不会跳过当天', () => {
  const { s,load } = newGame();
  s.sync(4*1440+510);
  assert.equal(plan(s).current.type,'photo');
  ok(s.eat('meal'));
  ok(s.study('energy'));
  const back = load();
  assert.equal(plan(back).count, 2);
  back.sync(5*1440+4);
  ok(back.sleep());
  assert.equal(back.state.absoluteMinute,5*1440+485);
  assert.equal(plan(back).count,0);
});

test('连续走完 16 个教学周和第 17 周考试，包含每周作业和跨日存档', () => {
  const game = newGame();
  let s = game.s;
  for (let day=0;day<calendar.examDayIndex;day++) {
    assert.equal(s.dayIndex,day);
    for (let i=0;i<10;i++) {
      const {current:t,ready} = plan(s);
      if (t.type === 'dorm') {
        assert.equal(ready,true,'missing goals on day '+day);
        ok(s.sleep(ready));
        break;
      }
      if (t.type === 'class') {
        s.sync(t.session.start);
        ok(s.startClass(t.id));
        s.answerRollCall();
        ok(s.finishClass('learn'));
      } else if (t.type === 'meal') ok(s.eat('meal'));
      else if (t.type === 'library') ok(t.doWork ? s.doHomework(t.course.id,s.week) : s.study(t.course.id));
      else if (t.type === 'photo') (s.state.campusLog[day] ??= {}).photo=true;
      else assert.fail('unexpected task '+t.type);
    }
    s = game.load();
    assert.equal(plan(s).stamps,day+1);
  }
  for (const id of s.state.enrollment) {
    assert.equal(s.grade(id).homeworkCompleted,calendar.teachingWeeks);
    assert.equal(s.grade(id).onTime,48);
  }
  assert.equal(s.week,17);
  for (const [id,mastery] of Object.entries({math:90,energy:50,programming:14})) s.state.mastery[id]=mastery;
  for (const expected of ['easy','medium','hard']) {
    const task=plan(s).current;
    assert.equal(task.type,'exam');
    s.sync(task.session.start);
    ok(s.startExam(task.id));
    assert.equal(s.state.activeExam.difficulty,expected);
    ok(s.submitExam(s.state.activeExam.questions.map(()=>0)));
    s=game.load();
  }
  assert.equal(plan(s).complete,true);
  assert.ok(s.state.semesterReport);
});
