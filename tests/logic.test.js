/**
 * ทดสอบตรรกะใน Logic.gs ด้วยข้อมูลจำลอง (ไม่ต้องใช้ Google)
 * รัน: node tests/logic.test.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const TODAY = new Date(2026, 10, 3); // 3 พ.ย. 2026
const d = (y, m, day) => new Date(y, m - 1, day);

const tabs = {
  Config: [['Key', 'Value'], ['BufferPct', 20], ['SoonDays', 3], ['AtRiskPct', 10], ['DelayMode', 'task']],
  Tasks: [
    ['Key', 'Name', 'Project', 'Type', 'Owner', 'Due', 'OrigDue', 'Status', 'Blocked', 'Created', 'Updated', 'EstHours'],
    ['A-1', 'Login API', 'Mobile', 'Planned', 'สมชาย', d(2026, 11, 1), d(2026, 10, 28), 'In Progress', 'N', d(2026, 10, 1), d(2026, 11, 2), 40],
    ['A-2', 'Push', 'Mobile', 'Planned', 'สมชาย', d(2026, 11, 5), d(2026, 11, 5), 'To Do', 'N', d(2026, 10, 1), d(2026, 11, 1), 16],
    ['A-3', 'Crash', 'Mobile', 'Bug', 'สมชาย', d(2026, 11, 10), d(2026, 11, 10), 'Blocked', 'Y', d(2026, 11, 1), d(2026, 11, 2), 8],
    ['B-1', 'Report', 'Admin', 'Planned', 'วิชัย', d(2026, 11, 20), d(2026, 11, 20), 'Done', 'N', d(2026, 10, 1), d(2026, 11, 2), 8],
    ['B-2', 'Test Report', 'Admin', 'Planned', 'นิดา', d(2026, 11, 22), d(2026, 11, 22), 'To Do', 'N', d(2026, 10, 1), d(2026, 11, 2), 8]
  ],
  Projects: [
    ['Project', 'JiraKey', 'Start', 'PlannedEnd', 'ForecastEnd'],
    ['Mobile', 'MOB', d(2026, 10, 1), d(2026, 11, 15), d(2026, 11, 15)],
    ['Admin', 'ADM', d(2026, 10, 10), d(2026, 11, 28), d(2026, 11, 28)]
  ],
  Phases: [['Project', 'Phase', 'Start', 'End'], ['Mobile', 'Dev', d(2026, 10, 10), d(2026, 11, 5)]],
  Resources: [
    ['Name', 'Role', 'Email', 'HoursPerMonth', 'LeaveHours', 'MeetingHours'],
    ['สมชาย', 'Backend', 'a@x.com', 160, 8, 8],
    ['วิชัย', 'Frontend', 'b@x.com', 160, 0, 8],
    ['นิดา', 'QA', 'c@x.com', 160, 0, 8]
  ],
  Roles: [['Email', 'Role'], ['pm@x.com', 'PM']],
  AI_Summary: [['CreatedAt', 'Hash', 'Text']]
};

const sheet = (rows) => ({
  getLastRow: () => rows.length,
  getDataRange: () => ({ getValues: () => rows })
});
const sandbox = {
  console, Date: class extends Date { constructor(...a) { super(...(a.length ? a : [TODAY.getTime()])); } static now() { return TODAY.getTime(); } },
  SpreadsheetApp: { getActive: () => ({ getSheetByName: (n) => (tabs[n] ? sheet(tabs[n]) : null) }) },
  Session: { getActiveUser: () => ({ getEmail: () => 'pm@x.com' }) },
  Utilities: { formatDate: (dt) => String(dt) },
  PropertiesService: {}, LockService: {}, ScriptApp: {}, UrlFetchApp: {}, MailApp: {}
};
vm.createContext(sandbox);
['Setup.gs', 'Util.gs', 'Logic.gs', 'Ai.gs'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', f), 'utf8'), sandbox, { filename: f }));

const out = vm.runInContext('getDashboardData()', sandbox);
let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  got=' + JSON.stringify(got) + ' want=' + JSON.stringify(want)));
};
const proj = (n) => out.projects.find((p) => p.name === n);
const person = (n) => out.people.find((p) => p.name === n);

eq('จำนวนโปรเจ็ค', out.stats.projects, 2);
eq('Task เลยกำหนด (Login API)', out.stats.late, 1);
eq('Mobile = At Risk (มี task เลยกำหนด/Blocked)', proj('Mobile').label, 'At Risk');
eq('Admin ความคืบหน้า 50%', proj('Admin').pct, 50);
eq('Top risk แรกคือ Login API (เลยกำหนด 2 วัน)', out.topRisks[0].name, 'Login API');
eq('Blocked ถูกนับเป็นความเสี่ยง', out.topRisks.some((r) => r.name === 'Crash'), true);
eq('QA ถูกทำเครื่องหมาย qa', out.people.filter((p) => p.qa).map((p) => p.name), ['นิดา']);
eq('PM สะกิดได้', out.user.canNudge, true);
eq('Delay rate > 0 (โหมด task)', out.stats.delayRate > 0, true);
// Allocation: เวลาใช้ได้ = (160-8-8)*0.8 = 115.2 ; งานเปิดที่ due เดือนนี้หรือเลยกำหนด = 40+16+8 = 64 -> 56%
eq('Allocation สมชาย = 56%', person('สมชาย').alloc, 56);
eq('วันที่เป็นข้อความ YYYY-MM-DD', out.tasks[0].due, '2026-11-01');
eq('task ส่งทั้งหมดแบบแบนราบ', out.tasks.length, 5);
eq('เฟสมี progress', proj('Mobile').phases[0].progress > 0, true);
eq('Fact ของ AI ไม่มีข้อมูลดิบ (มีแค่สรุป)', Object.keys(vm.runInContext('buildFacts_(getDashboardData())', sandbox)).sort(),
  ['date', 'overdueTasks', 'overloadedPeople', 'projectCount', 'projects', 'timelineDelayRatePct', 'topRiskTasks']);
try { JSON.stringify(out); eq('ส่งผ่าน google.script.run ได้ (JSON ได้)', true, true); } catch (e) { eq('JSON', false, true); }

console.log(fail ? '\nล้มเหลว ' + fail + ' ข้อ' : '\nผ่านทุกข้อ');
process.exit(fail ? 1 : 0);
