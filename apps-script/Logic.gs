/**
 * Logic.gs: คำนวณทุกตัวชี้วัดตาม docs/dashboard-spec.md ข้อ 6
 * และสร้างข้อมูลให้หน้า Dashboard (รูปทรงเดียวกับตัวแปร PROJ / devs ใน mockup)
 *
 * หมายเหตุ: google.script.run ส่ง Date ไม่ได้ ทุกค่าที่ส่งกลับต้องเป็น string/number/boolean
 */

var OPEN_ = function (t) { return t.Status !== 'Done'; };

/** ป้ายความเสี่ยงของ task: blocked | late | soon | '' */
function riskOf_(t, today, cfg) {
  if (!OPEN_(t)) return '';
  var due = toDate_(t.Due);
  if (t.Blocked === 'Y' || t.Status === 'Blocked') return 'blocked';
  if (!due) return '';
  var d = daysBetween_(today, due);
  if (d < 0) return 'late';
  if (d <= num_(cfg.SoonDays, 3) && t.Status === 'To Do') return 'soon';
  return '';
}

function riskNote_(t, today) {
  var due = toDate_(t.Due);
  var d = due ? daysBetween_(today, due) : 0;
  if (t.Blocked === 'Y' || t.Status === 'Blocked') return { text: 'ติดปัญหา (Blocked)', cls: 'red' };
  if (d < 0) return { text: 'เลยกำหนด ' + Math.abs(d) + ' วัน', cls: 'red' };
  return { text: 'เสี่ยงไม่ทัน อีก ' + d + ' วัน', cls: 'orange' };
}

function usableHours_(res, cfg) {
  var h = num_(res.HoursPerMonth, 160) - num_(res.LeaveHours, 0) - num_(res.MeetingHours, 0);
  return Math.max(1, h * (1 - num_(cfg.BufferPct, 20) / 100));
}

function statusTone_(label) { return label === 'Overdue' ? 'red' : label === 'At Risk' ? 'yellow' : 'green'; }

function getDashboardData() {
  var today = startOfDay_(new Date());
  var cfg = getConfig_();
  var tasks = readTab_(TAB.TASKS);
  var projects = readTab_(TAB.PROJECTS);
  var phases = readTab_(TAB.PHASES);
  var resources = readTab_(TAB.RESOURCES);
  var email = currentEmail_();
  var role = roleOf_(email);

  var PROJ = {};
  var dueSum = 0, plannedSum = 0, lateDaysSum = 0, forecastLateSum = 0;

  projects.forEach(function (p) {
    var name = String(p.Project);
    var mine = tasks.filter(function (t) { return t.Project === name; });
    var done = mine.filter(function (t) { return t.Status === 'Done'; }).length;
    var open = mine.filter(OPEN_);
    var total = mine.length;
    var pct = total ? Math.round(done / total * 100) : 0;
    var start = toDate_(p.Start), pend = toDate_(p.PlannedEnd), fend = toDate_(p.ForecastEnd) || pend;
    var planDays = start && pend ? Math.max(1, daysBetween_(start, pend)) : 0;

    var lateTasks = open.filter(function (t) { return riskOf_(t, today, cfg) === 'late'; });
    var blocked = open.filter(function (t) { return riskOf_(t, today, cfg) === 'blocked'; });
    var lateDays = lateTasks.reduce(function (s, t) { return s + Math.abs(daysBetween_(today, toDate_(t.Due))); }, 0);

    var expected = start && pend ? Math.max(0, Math.min(100, daysBetween_(start, today) / planDays * 100)) : 0;
    var label;
    if (pend && pend < today && open.length) label = 'Overdue';
    else if (lateTasks.length || blocked.length || (expected - pct) > num_(cfg.AtRiskPct, 10)) label = 'At Risk';
    else label = 'On Track';

    var nextDue = open.map(function (t) { return toDate_(t.Due); }).filter(Boolean).sort(function (a, b) { return a - b; })[0];
    var owners = {};
    mine.forEach(function (t) { if (t.Owner) owners[t.Owner] = 1; });

    var projPhases = phases.filter(function (x) { return x.Project === name; });
    var span = start && (fend || pend) ? Math.max(1, daysBetween_(start, fend || pend)) : 1;
    var ph = projPhases.map(function (x) {
      var s = toDate_(x.Start), e = toDate_(x.End);
      var left = s && start ? Math.max(0, daysBetween_(start, s) / span * 100) : 0;
      var w = s && e ? Math.max(3, daysBetween_(s, e) / span * 100) : 5;
      var cls = e && e < today ? 'g-green' : s && s <= today ? (label === 'On Track' ? 'g-green' : 'g-yellow') : 'g-accent';
      return [String(x.Phase), Math.round(left), Math.round(Math.min(w, 100 - left)), cls, ''];
    });

    var hist = mine.slice().filter(function (t) { return toDate_(t.Updated); })
      .sort(function (a, b) { return toDate_(b.Updated) - toDate_(a.Updated); }).slice(0, 3)
      .map(function (t) { return [t.Name, '→ ' + t.Status, t.Status === 'Done' ? 't-green' : t.Status === 'Blocked' ? 't-red' : 't-yellow', thShort_(toDate_(t.Updated))]; });

    var dr = 0;
    if (String(cfg.DelayMode) === 'project') dr = planDays && fend && pend ? Math.max(0, daysBetween_(pend, fend)) / planDays * 100 : 0;
    else dr = planDays ? lateDays / planDays * 100 : 0;
    plannedSum += planDays;
    lateDaysSum += lateDays;
    forecastLateSum += (planDays && fend && pend) ? Math.max(0, daysBetween_(pend, fend)) : 0;

    PROJ[name] = {
      st: statusTone_(label), lb: label, pct: pct, done: done, total: total,
      todo: mine.filter(function (t) { return t.Status === 'To Do'; }).length,
      prog: mine.filter(function (t) { return t.Status === 'In Progress' || t.Status === 'Blocked'; }).length,
      due: nextDue ? thShort_(nextDue) : '-', late: !!(nextDue && nextDue < today),
      start: thLong_(start), end: thLong_(pend) + (label === 'Overdue' ? ' (เลยกำหนด)' : ''),
      av: Object.keys(owners).slice(0, 3).map(function (n) { return String(n).slice(0, 2); }),
      extra: [], ph: ph, hist: hist, dr: Math.round(dr * 10) / 10
    };
  });

  // Resources -> devs / qaTasks
  var devs = {}, qaTasks = {}, fullCount = 0;
  var nowMonth = today.getMonth(), nowYear = today.getFullYear();
  var known = {};
  resources.forEach(function (r) { known[String(r.Name)] = 1; });

  resources.forEach(function (r) {
    var name = String(r.Name);
    var mine = tasks.filter(function (t) { return t.Owner === name; });
    var isQa = /qa|test/i.test(String(r.Role));
    var risky = function (t) { return riskOf_(t, today, cfg); };
    var rows = function (t, withProj) {
      var base = [t.Name, t.Type, thShort_(toDate_(t.Due)), t.Status, risky(t)];
      return withProj ? base.concat([t.Project]) : base;
    };
    if (isQa) {
      qaTasks[name] = { role: String(r.Role), tasks: mine.filter(OPEN_).map(function (t) { return rows(t, true); }) };
      return;
    }
    var usable = usableHours_(r, cfg);
    var thisMonthOpen = mine.filter(function (t) {
      var d = toDate_(t.Due);
      return OPEN_(t) && d && ((d.getFullYear() === nowYear && d.getMonth() === nowMonth) || d < today);
    });
    var assigned = thisMonthOpen.reduce(function (s, t) { return s + num_(t.EstHours, 8); }, 0);
    var alloc = Math.round(assigned / usable * 100);
    if (alloc >= 100) fullCount++;

    var byProj = {};
    mine.forEach(function (t) { (byProj[t.Project] = byProj[t.Project] || []).push(t); });
    var plist = Object.keys(byProj).map(function (pn) {
      var hrs = byProj[pn].filter(function (t) { return thisMonthOpen.indexOf(t) > -1; }).reduce(function (s, t) { return s + num_(t.EstHours, 8); }, 0);
      var pr = PROJ[pn] || { st: 'green', lb: 'On Track' };
      return { p: pn, a: Math.round(hrs / usable * 100), s: pr.st, n: pr.lb, tasks: byProj[pn].map(function (t) { return rows(t, false); }) };
    });
    var months = [0, 1, 2].map(function (k) {
      var m = new Date(nowYear, nowMonth + k, 1);
      var n = mine.filter(function (t) { var d = toDate_(t.Due); return OPEN_(t) && d && d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }).length;
      return [TH_MONTH[m.getMonth()], n];
    });
    devs[name] = {
      role: String(r.Role), alloc: alloc, projects: plist, months: months,
      late: mine.filter(function (t) { return risky(t) === 'late'; }).length,
      total: mine.filter(function (t) { return t.Status === 'Done'; }).length + ' / ' + mine.length
    };
  });

  // task ที่เจ้าของไม่อยู่ในแท็บ Resources -> ใส่ extra ของโปรเจ็ค (ไม่ให้หาย)
  tasks.forEach(function (t) {
    if (PROJ[t.Project] && !known[String(t.Owner)]) {
      PROJ[t.Project].extra.push([t.Name, t.Type, thShort_(toDate_(t.Due)), t.Status, riskOf_(t, today, cfg), String(t.Owner || '-')]);
    }
  });

  // High Risk Alert: 3 อันดับแรกทั้งหมด + note ต่อชื่อ task
  var noteMap = {};
  var risky = tasks.filter(function (t) { return riskOf_(t, today, cfg) !== ''; }).map(function (t) {
    var n = riskNote_(t, today);
    noteMap[t.Name] = n.text;
    var due = toDate_(t.Due);
    var sev = (riskOf_(t, today, cfg) === 'soon' ? 0 : 1000) + (due ? -daysBetween_(today, due) : 0);
    return { key: String(t.Key), n: String(t.Name), own: String(t.Owner || '-'), proj: String(t.Project), note: n.text, cls: n.cls, sev: sev };
  }).sort(function (a, b) { return b.sev - a.sev; });

  var openTasks = tasks.filter(OPEN_);
  var ai = readTab_(TAB.AI).slice(-1)[0] || {};
  return {
    updated: Utilities.formatDate(new Date(), 'Asia/Bangkok', 'd MMM yyyy HH:mm'),
    todayText: thLong_(today),
    todayParts: [today.getMonth() + 1, today.getDate(), today.getFullYear()],
    user: { email: email, role: role, canNudge: role === 'PM' },
    PROJ: PROJ, devs: devs, qaTasks: qaTasks, noteMap: noteMap,
    topRisks: risky.slice(0, 3),
    stats: {
      projects: Object.keys(PROJ).length,
      done: tasks.length - openTasks.length, total: tasks.length,
      late: openTasks.filter(function (t) { return riskOf_(t, today, cfg) === 'late'; }).length,
      fullResources: fullCount,
      delayRate: plannedSum ? Math.round((String(cfg.DelayMode) === 'project' ? forecastLateSum : lateDaysSum) / plannedSum * 1000) / 10 : 0,
      delayMode: String(cfg.DelayMode || 'task')
    },
    ai: { text: ai.Text ? String(ai.Text) : '', at: ai.CreatedAt ? Utilities.formatDate(toDate_(ai.CreatedAt), 'Asia/Bangkok', 'd MMM HH:mm') : '' }
  };
}
