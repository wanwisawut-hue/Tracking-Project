/**
 * ทดสอบฟังก์ชันคำนวณฝั่งหน้าจอ (Core) และข้อมูลตัวอย่าง (demoData) ใน apps-script/Index.html
 * ใช้ dayjs จำลองแบบเล็ก ๆ ให้รันด้วย node ได้โดยไม่ต้องติดตั้งอะไร
 * รัน: node tests/core.test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Index.html'), 'utf8');
const grab = (id) => {
  const m = html.match(new RegExp('<script id="' + id + '">([\\s\\S]*?)</script>'));
  if (!m) throw new Error('ไม่พบ script id=' + id);
  return m[1];
};

// dayjs จำลอง: เฉพาะเมธอดที่โค้ดใช้
function dayjs(v) {
  const d = v === undefined ? new Date() : (v instanceof Object && v.$d ? new Date(v.$d) : new Date(typeof v === 'string' && v.length === 10 ? v + 'T00:00:00' : v));
  const w = {
    $d: d,
    date: (n) => { if (n === undefined) return d.getDate(); const x = new Date(d); x.setDate(n); return dayjs(x); },
    month: () => d.getMonth(),
    year: () => d.getFullYear(),
    add: (n, unit) => { const x = new Date(d); if (unit === 'month') x.setMonth(x.getMonth() + n); else x.setDate(x.getDate() + n); return dayjs(x); },
    diff: (o) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(o.$d.getFullYear(), o.$d.getMonth(), o.$d.getDate())) / 86400000),
    format: (f) => {
      const p = (n) => (n < 10 ? '0' + n : '' + n);
      return f.replace('YYYY', d.getFullYear()).replace('MM', p(d.getMonth() + 1)).replace('DD', p(d.getDate()))
        .replace('HH', p(d.getHours())).replace('mm', p(d.getMinutes())).replace('MMM', 'x').replace('D', d.getDate());
    }
  };
  return w;
}

const ctx = { dayjs, console };
vm.createContext(ctx);
vm.runInContext(grab('core'), ctx);
vm.runInContext(grab('demo'), ctx);

let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  got=' + JSON.stringify(got) + ' want=' + JSON.stringify(want)));
};
const run = (code) => vm.runInContext(code, ctx);

// ---- ฟังก์ชันพื้นฐาน ----
eq('fmt วันที่ไทย', run("Core.fmt('2026-11-04')"), '4 พ.ย.');
eq('fmt ว่าง', run("Core.fmt('')"), '-');
eq('daysLeft', run("Core.daysLeft('2026-11-08','2026-11-03')"), 5);
eq('daysLeft เลยกำหนด', run("Core.daysLeft('2026-11-01','2026-11-03')"), -2);
eq('barTone แดง 0-3', run("[0,3].map(Core.barTone)"), ['red', 'red']);
eq('barTone เหลือง 4-7', run("[4,7].map(Core.barTone)"), ['yellow', 'yellow']);
eq('barTone เขียว 8+', run("Core.barTone(8)"), 'green');
eq('allocTone', run("[120,100,95,90,60].map(Core.allocTone)"), ['red', 'yellow', 'yellow', 'yellow', 'green']);
eq('priority: Done = Low', run("Core.priority({status:'Done',risk:'',type:'Planned'})"), 'Low');
eq('priority: Bug = High', run("Core.priority({status:'To Do',risk:'',type:'Bug'})"), 'High');
eq('priority: ปกติ = Medium', run("Core.priority({status:'To Do',risk:'',type:'Planned'})"), 'Medium');

// ---- ลำดับความเร่งด่วน: เลยกำหนด > ติดปัญหา > Bug > ใกล้ครบ ----
run("var T='2026-11-03'; var mk=(n,due,risk,type)=>({key:n,name:n,due:due,risk:risk,type:type||'Planned'});");
eq('rank: เลยกำหนดมาก่อนติดปัญหา', run("[mk('b','2026-11-10','blocked'),mk('l','2026-11-02','late')].sort((a,b)=>Core.rank(a,T)-Core.rank(b,T)).map(x=>x.name)"), ['l', 'b']);
eq('rank: Bug มาก่อนงานปกติวันเดียวกัน', run("[mk('p','2026-11-08','','Planned'),mk('g','2026-11-08','','Bug')].sort((a,b)=>Core.rank(a,T)-Core.rank(b,T)).map(x=>x.name)"), ['g', 'p']);

// ---- ข้อมูลตัวอย่าง ----
const demo = run('demoData()');
eq('demo: 5 โปรเจ็ค', demo.projects.length, 5);
eq('demo: คนในทีม 6 (รวม QA)', demo.people.length, 6);
eq('demo: มี QA 1 คน', demo.people.filter((p) => p.qa).length, 1);
eq('demo: task ทุกอันมีวันที่ YYYY-MM-DD', demo.tasks.every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.due)), true);
eq('demo: key ไม่ซ้ำ', new Set(demo.tasks.map((t) => t.key)).size, demo.tasks.length);
eq('demo: topRisks ไม่เกิน 3 และเรียงรุนแรงสุดก่อน', demo.topRisks.length === 3 && demo.topRisks[0].sev >= demo.topRisks[1].sev, true);
eq('demo: JSON ได้', (() => { try { JSON.stringify(demo); return true; } catch (e) { return false; } })(), true);

// ---- สถิติรายเดือน ----
ctx.demo = demo;
const key = run('Core.monthKey(demo.today)');
const ms = run('Core.monthStats(demo.tasks,Core.monthKey(demo.today),demo.today)');
eq('monthStats: นับ task รวมตรงกับที่กรองเอง', ms.total, demo.tasks.filter((t) => t.due.slice(0, 7) === key).length);
eq('monthStats: งานแทรก <= ทั้งหมด', ms.unpl <= ms.total, true);
eq('monthStats: เปอร์เซ็นต์ 0-100', ms.unplPct >= 0 && ms.unplPct <= 100, true);
eq('monthOptions: 3 เดือน เรียงต่อกัน', run('Core.monthOptions(demo.today)').length, 3);

// ---- เตือนรายคน ----
const w = run("Core.warnings(demo.people.find(p=>p.name==='สมชาย'),demo.tasks)");
eq('warnings: สมชาย (alloc 115%) มี overload', w.some((x) => /Overload/.test(x.text)), true);
eq('warnings: มี Blocked', w.some((x) => /Blocked/.test(x.text)), true);
eq('verdict: เสี่ยงสูง', run("Core.verdict(Core.warnings(demo.people.find(p=>p.name==='สมชาย'),demo.tasks))").text, 'เสี่ยงสูง');
eq('verdict: ไม่มีคำเตือน = ปกติ', run('Core.verdict([])').text, 'ปกติ');

// ---- Gantt ----
const gp = run('Core.ganttFromProjects(demo.projects)');
eq('gantt โปรเจ็ค: ทุกแถบวันจบหลังวันเริ่ม', gp.every((g) => g.end > g.start), true);
const gph = run("Core.ganttFromPhases(demo.projects[0],demo.today)");
eq('gantt phase: มี id/name/start/end', gph.every((g) => g.id && g.name && g.start && g.end), true);
eq('gantt phase: วันจบ = วันเริ่ม ถูกดันเป็น +1 วัน', run("Core.ganttFromPhases({name:'X',tone:'green',phases:[{name:'a',start:'2026-11-01',end:'2026-11-01',progress:0}]},'2026-11-03')")[0].end, '2026-11-02');

// ---- แจ้งเตือนของโปรเจ็ค ----
const al = run("Core.projAlerts(demo.tasks,'Payment Gateway')");
eq('projAlerts: Payment Gateway มี Refund Flow และ Webhook Retry', al.map((a) => a.name).sort(), ['Refund Flow', 'Webhook Retry']);

console.log(fail ? '\nล้มเหลว ' + fail + ' ข้อ' : '\nผ่านทุกข้อ');
process.exit(fail ? 1 : 0);
