/**
 * Logic.gs: คำนวณตัวชี้วัดตาม docs/dashboard-spec.md ข้อ 6 ฝั่งเซิร์ฟเวอร์
 * (ใช้กับ AI Summary และส่งให้หน้าจอ)
 *
 * หมายเหตุ: google.script.run ส่ง Date ไม่ได้ ทุกค่าที่ส่งกลับต้องเป็น string/number/boolean
 * วันที่ทั้งหมดส่งเป็นข้อความ YYYY-MM-DD ให้ Day.js ฝั่งหน้าจอใช้ต่อ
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
  var projRows = readTab_(TAB.PROJECTS);
  var phaseRows = readTab_(TAB.PHASES);
  var resources = readTab_(TAB.RESOURCES);
  var email = currentEmail_();
  var role = roleOf_(email);

  // ----- โปรเจ็ค -----
  var plannedSum = 0, lateDaysSum = 0, forecastLateSum = 0;
  var projects = projRows.map(function (p) {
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

    var phases = phaseRows.filter(function (x) { return x.Project === name; }).map(function (x) {
      var s = toDate_(x.Start), e = toDate_(x.End), prog = 0;
      if (s && e) {
        if (e < today) prog = 100;
        else if (s <= today) prog = Math.round(daysBetween_(s, today) / Math.max(1, daysBetween_(s, e)) * 100);
      }
      return { name: String(x.Phase), start: iso_(s), end: iso_(e), progress: prog };
    });

    var hist = mine.filter(function (t) { return toDate_(t.Updated); })
      .sort(function (a, b) { return toDate_(b.Updated) - toDate_(a.Updated); }).slice(0, 3)
      .map(function (t) { return { name: String(t.Name), status: String(t.Status), at: iso_(toDate_(t.Updated)) }; });

    var dr = 0;
    if (String(cfg.DelayMode) === 'project') dr = planDays && fend && pend ? Math.max(0, daysBetween_(pend, fend)) / planDays * 100 : 0;
    else dr = planDays ? lateDays / planDays * 100 : 0;
    plannedSum += planDays;
    lateDaysSum += lateDays;
    forecastLateSum += (planDays && fend && pend) ? Math.max(0, daysBetween_(pend, fend)) : 0;

    return {
      name: name, label: label, tone: statusTone_(label), pct: pct, done: done, total: total,
      todo: mine.filter(function (t) { return t.Status === 'To Do'; }).length,
      prog: mine.filter(function (t) { return t.Status === 'In Progress' || t.Status === 'Blocked'; }).length,
      nextDue: iso_(nextDue), late: !!(nextDue && nextDue < today),
      start: iso_(start), end: iso_(pend), delayRate: Math.round(dr * 10) / 10,
      owners: Object.keys(owners), phases: phases, hist: hist
    };
  });

  // ----- คนในทีม -----
  var nowMonth = today.getMonth(), nowYear = today.getFullYear(), fullCount = 0;
  var people = resources.map(function (r) {
    var name = String(r.Name);
    var mine = tasks.filter(function (t) { return t.Owner === name; });
    var usable = usableHours_(r, cfg);
    var counted = mine.filter(function (t) {
      var d = toDate_(t.Due);
      return OPEN_(t) && d && ((d.getFullYear() === nowYear && d.getMonth() === nowMonth) || d < today);
    });
    var assigned = counted.reduce(function (s, t) { return s + num_(t.EstHours, 8); }, 0);
    var alloc = Math.round(assigned / usable * 100);
    var isQa = /qa|test/i.test(String(r.Role));
    if (!isQa && alloc >= 100) fullCount++;
    return {
      name: name, role: String(r.Role), qa: isQa, alloc: alloc,
      assignedHours: Math.round(assigned * 10) / 10, usableHours: Math.round(usable * 10) / 10,
      late: mine.filter(function (t) { return riskOf_(t, today, cfg) === 'late'; }).length,
      done: mine.filter(function (t) { return t.Status === 'Done'; }).length, total: mine.length
    };
  });

  // ----- task ทั้งหมด (แบนราบ ให้หน้าจอจัดกลุ่มเอง) -----
  var flat = tasks.map(function (t) {
    var r = riskOf_(t, today, cfg);
    return {
      key: String(t.Key), name: String(t.Name), project: String(t.Project), type: String(t.Type || 'Planned'),
      owner: String(t.Owner || ''), due: iso_(toDate_(t.Due)), origDue: iso_(toDate_(t.OrigDue)),
      status: String(t.Status), risk: r, note: r ? riskNote_(t, today).text : '',
      est: num_(t.EstHours, 0), updated: iso_(toDate_(t.Updated))
    };
  });

  // ----- High Risk Alert: เรียงรุนแรงสุดก่อน -----
  var topRisks = tasks.filter(function (t) { return riskOf_(t, today, cfg) !== ''; }).map(function (t) {
    var n = riskNote_(t, today), due = toDate_(t.Due);
    var sev = (riskOf_(t, today, cfg) === 'soon' ? 0 : 1000) + (due ? -daysBetween_(today, due) : 0);
    return { key: String(t.Key), name: String(t.Name), owner: String(t.Owner || '-'), project: String(t.Project), note: n.text, tone: n.cls, sev: sev };
  }).sort(function (a, b) { return b.sev - a.sev; }).slice(0, 3);

  var open = tasks.filter(OPEN_);
  var ai = readTab_(TAB.AI).slice(-1)[0] || {};
  return {
    updated: Utilities.formatDate(new Date(), 'Asia/Bangkok', 'd MMM yyyy HH:mm'),
    today: iso_(today),
    user: { email: email, role: role, canNudge: role === 'PM' },
    projects: projects, people: people, tasks: flat, topRisks: topRisks,
    stats: {
      projects: projects.length,
      done: tasks.length - open.length, total: tasks.length,
      late: open.filter(function (t) { return riskOf_(t, today, cfg) === 'late'; }).length,
      fullResources: fullCount,
      delayRate: plannedSum ? Math.round((String(cfg.DelayMode) === 'project' ? forecastLateSum : lateDaysSum) / plannedSum * 1000) / 10 : 0,
      delayMode: String(cfg.DelayMode || 'task')
    },
    config: { soonDays: num_(cfg.SoonDays, 3), bufferPct: num_(cfg.BufferPct, 20) },
    ai: { text: ai.Text ? String(ai.Text) : '', at: ai.CreatedAt ? iso_(toDate_(ai.CreatedAt)) : '' }
  };
}
