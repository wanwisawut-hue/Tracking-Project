/**
 * Setup.gs
 * รันครั้งเดียวหลังสร้างโปรเจ็ค: สร้างแท็บ + หัวคอลัมน์ + ค่าตั้งต้น + Trigger
 * วิธีรัน: เลือกฟังก์ชัน setupAll แล้วกด Run (ครั้งแรกต้องกดอนุญาต)
 */

var TAB = {
  CONFIG: 'Config',
  TASKS: 'Tasks',
  PROJECTS: 'Projects',
  PHASES: 'Phases',
  RESOURCES: 'Resources',
  ROLES: 'Roles',
  AI: 'AI_Summary',
  ARCHIVE: 'Archive',
  SNAPSHOTS: 'Snapshots'
};

var HEADERS = {
  Tasks: ['Key', 'Name', 'Project', 'Type', 'Owner', 'Due', 'OrigDue', 'Status', 'Blocked', 'Created', 'Updated', 'EstHours'],
  Projects: ['Project', 'JiraKey', 'Start', 'PlannedEnd', 'ForecastEnd'],
  Phases: ['Project', 'Phase', 'Start', 'End'],
  Resources: ['Name', 'Role', 'Email', 'HoursPerMonth', 'LeaveHours', 'MeetingHours'],
  Roles: ['Email', 'Role'],
  AI_Summary: ['CreatedAt', 'Hash', 'Text'],
  Archive: ['Key', 'Name', 'Project', 'Type', 'Owner', 'Due', 'OrigDue', 'Status', 'Blocked', 'Created', 'Updated', 'EstHours'],
  Snapshots: ['Month', 'TasksDue', 'Unplanned', 'DelayRate']
};

var DEFAULT_CONFIG = [
  ['Key', 'Value', 'อธิบาย'],
  ['BufferPct', 20, 'ส่วนเผื่อสำหรับงานแทรก (%) ใช้คำนวณ Allocation'],
  ['SoonDays', 3, 'กี่วันก่อน due ถึงเรียก "เสี่ยงไม่ทัน" (ถ้ายังเป็น To Do)'],
  ['AtRiskPct', 10, 'ช้ากว่าแผนกี่ % ถึงเรียก At Risk'],
  ['DelayMode', 'task', 'task = รวมวันที่แต่ละ task เลยกำหนด | project = วันจบคาดการณ์ - วันจบตามแผน'],
  ['ArchiveDays', 90, 'task ที่ Done เกินกี่วันย้ายไปแท็บ Archive'],
  ['JiraProjectKeys', '', 'Jira Project Key ของทีมเรา คั่นด้วยจุลภาค เช่น PET,CRM'],
  ['JiraLookbackDays', 7, 'ดึง task ที่เปลี่ยนในกี่วันล่าสุด (รอบแรกใช้ 365)'],
  ['GeminiModel', 'gemini-2.5-flash-lite', 'ชื่อรุ่น Gemini (เช็กชื่อรุ่นล่าสุดที่เอกสารทางการ)'],
  ['NudgeCooldownHours', 24, 'กันสะกิด task เดิมซ้ำภายในกี่ชั่วโมง']
];

function setupAll() {
  var ss = ss_();
  var made = [];

  // Config
  var cfg = ss.getSheetByName(TAB.CONFIG);
  if (!cfg) {
    cfg = ss.insertSheet(TAB.CONFIG);
    cfg.getRange(1, 1, DEFAULT_CONFIG.length, 3).setValues(DEFAULT_CONFIG);
    cfg.setFrozenRows(1);
    made.push(TAB.CONFIG);
  }

  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]).setFontWeight('bold');
      sh.setFrozenRows(1);
      made.push(name);
    }
  });

  setupTriggers();
  Logger.log('สร้างแท็บใหม่: ' + (made.join(', ') || '(ไม่มี มีครบแล้ว)'));
  Logger.log('ต่อไป: ใส่ค่าใน Config, Roles (อีเมล PM), Resources แล้วตั้ง Script Properties ตาม README');
}

/** ตั้งเวลารันอัตโนมัติ (ลบของเก่าก่อน กันซ้ำ) */
function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'syncAll' || f === 'monthlyMaintenance') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncAll').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('monthlyMaintenance').timeBased().onMonthDay(1).atHour(2).create();
}
