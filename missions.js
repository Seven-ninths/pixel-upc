(() => {
  'use strict';

  const { calendar, courses, foods } = window.PixelStudentGame;
  const dorm = '19号学生公寓';
  const sites = ['创造太阳', '子元广场', '逸夫楼钟塔', '求索园', '体育馆', '小黄山', '荟萃广场'];
  const sections = ['初到唐岛湾', '找到自己的节奏', '期中之后', '最后四周', '期末周'];
  const moments = {
    math: [
      ['同桌把笔记本推了过来', '“我只抄到了公式，你能帮我把老师刚画的图补上吗？”', '一起补图', '先整理自己的推导'],
      ['一张折过的草稿纸', '“我算了两遍都不一样。你记推导，我来核对每一步，行吗？”', '分工记录', '独立演算'],
    ],
    energy: [
      ['阶梯教室的最后一排', '“投影上的字太小了，能把你记的那组数据给我看一眼吗？”', '递去笔记', '专心听讲'],
      ['宿舍用电调查', '“老师让我们留意身边的能源消耗。你能帮我记下调查表的栏目吗？”', '一起记表格', '先听案例'],
    ],
    programming: [
      ['机房里的求助', '“刚才投影切得太快，能把运行步骤再写一遍给我吗？”', '写下步骤', '先调自己的程序'],
      ['隔壁的键盘停了', '“你帮我记一下报错的位置，我再跑一遍看看？”', '记录报错', '整理自己的代码'],
    ],
  };

  function moment(session) {
    const choices = moments[session.courseId];
    return choices[(session.week - 1 + session.weekday) % choices.length];
  }

  function clock(minute) {
    const t = Math.floor(minute) % calendar.dayMinutes;
    return [Math.floor(t / 60), t % 60].map(n => String(n).padStart(2, '0')).join(':');
  }

  function plan(student) {
    const {state, dayIndex: day, week} = student;
    const now = state.absoluteMinute;
    const chapter = Math.min(4, Math.floor((week - 1) / 4));
    const log = state.campusLog[day] || {};
    const stamps = Object.values(state.campusLog).filter(record => record.stamp).length;
    const tasks = [];
    const finals = day >= calendar.examDayIndex;
    const schedule = student.schedule(finals ? calendar.examDayIndex : day);
    const dayName = finals ? '最后一张答卷' : day === 0 ? '开学第一天' :
      !schedule.length ? '镜头里的唐岛湾' : ['赶在铃响之前', '教室之间', '课后有约', '留给自己的半天'][day % 7];
    const base = { chapter: sections[chapter], dayName, day, tasks, log, stamps, finals };
    if (state.semesterReport) return { ...base, dayName:'这一学期，完成了', complete:true };

    const addSession = session => {
      const exam = session.kind === 'exam';
      const late = now > session.start && session.status !== 'completed';
      const playing = session.status === 'active';
      const done = session.status === 'completed';
      const missed = session.status === 'missed';
      const at = clock(session.start);
      const time = exam && late && !playing ? '待交卷' : at;
      const title = session.title + (exam ? ' · 期末考试' : '');
      const lesson = session.lesson?.title;
      const detail = exam
        ? '考前掌握度 ' + Math.round(state.mastery[session.courseId]) + '。' +
          (playing ? '已经作答的题目会保留，回到考场继续交卷。' : late ? '仍可在原考场参加考试。' : '提前到达可以在考场等待。作答并交卷后计入总评。')
        : playing ? '继续听完' + session.teacher + '老师的课。课堂进度 ' + (state.activeClass.segment + 1) + '/3。'
        : (late ? '已经上课了，' + clock(session.end) + ' 前还可以到课。' : at + ' 前到教室找个空座，点名时记得应到。') +
          (lesson ? '今天学「' + lesson + '」。' : '');
      tasks.push({ id:session.id, type:session.kind, session, title, place:session.landmark, room:session.room,
        detail, time, done, missed, playing, result: exam ? '已交卷' : session.attendance === 'late' ? '迟到' : '已下课' });
    };

    if (finals) {
      schedule.forEach(addSession);
    } else {
      const morning = s => s.start % calendar.dayMinutes < 720;
      schedule.filter(morning).forEach(addSession);
      if (!schedule.length) {
        const site = sites[(Math.floor(day / 7) * 3 + day % 7) % sites.length];
        tasks.push({id:'photo',type:'photo',title:'给校园拍张明信片',place:site,time:'采风',
          detail:'班级相册还缺一张「' + site + '」。走近地标，调整镜头后按 P 拍照。',done:!!log.photo,result:'已拍摄'});
      }
      const meal = foods.meal;
      tasks.push({id:'meal',type:'meal',title:'去食堂吃顿热饭',time:'饭点',
        place:['唐岛湾餐厅','荟萃苑餐厅','玉兰苑餐厅','学苑餐厅'][day % 4],
        detail:(log.choice === 'help' ? '同桌发来消息，“笔记收到了，今天的窗口还没排长队！”' : '食堂刚出了热菜，去窗口取一份正餐。') +
          '校内任一餐厅都算。¥' + meal.price + ' · ' + meal.minutes + ' 分钟。',
        done:!!log.meal, result:'已用餐', blocked:state.life.allowance < meal.price ? '余额不足' : '', duration:meal.minutes});
      const enrolled = state.enrollment.map(id => courses.find(c => c.id === id));
      const works = enrolled.map(c => student.homework(c.id,week));
      const today = works.find(work => work.completedAt != null && Math.floor(work.completedAt/calendar.dayMinutes) === day);
      const work = today || works.find(w => w.status === 'available' || w.status === 'upcoming');
      const subject = work ? enrolled.find(c => c.id === work.courseId) :
        enrolled.slice().sort((a,b) => state.mastery[a.id] - state.mastery[b.id])[0];
      const inTime = work && work.availableAt <= now;
      const doWork = !!inTime && (state.life.energy >= 12 || !!today);
      const cost = doWork ? 12 : 9;
      const done = !!today || !!log.study;
      tasks.push({id:'library',type:'library',time:'课外',place:day % 2 ? '图书馆总馆' : '图书馆东馆',
        title:log.study && !today ? '图书馆自习' : (doWork ? '写作业 · ' : '自习 · ') + subject.title,
        detail:(doWork ? '在书桌上完成本周的' + subject.title + '作业，也可以任选一科自习。' :
          '找张空桌复习' + subject.title + '，提升期末考试前的掌握度。') +
          '30 分钟 · 精力 −' + cost + '。',course:subject,doWork,
        done,result:today ? '已提交' : '已自习',blocked:state.life.energy < 9 ? '精力不足' : '',duration:30});
      schedule.filter(s => !morning(s)).forEach(addSession);
      tasks.push({id:'dorm',type:'dorm',title:'回寝室收尾',place:dorm,time:'归寝',
        detail:'回到 19 号公寓，点击床铺休息到早上 08:05。睡前可以看看室友发来的消息。'});
    }

    // A fast-forward, late arrival or elective change may reorder the next stop.
    // Rebuild from attendance and activity records instead of advancing a saved cursor.
    const remaining = tasks.filter(t => !t.done && !t.missed && !t.blocked);
    const nextClass = remaining.find(t => t.session);
    const active = remaining.find(t => t.playing);
    let current = active || remaining[0];
    if (!active && nextClass && !current?.session && nextClass.session.start - now < (current?.duration || 0) + 12) {
      current = nextClass;
    }
    if (!active && !finals && !nextClass && now % calendar.dayMinutes >= 1410) current = tasks.at(-1);
    const ready = !finals && tasks.slice(0,-1).every(t => t.done);
    if (ready) current.detail = '今天的安排全部完成了！回寝室休息，收下今天的校园日章。';
    return { ...base, current, ready, count:tasks.filter(t => t.done).length };
  }

  window.PixelMissions = { plan, moment };
})();
