/**
 * Jira.gs: ดึง task จาก Jira ลงแท็บ Tasks (เฉพาะ Project Key ของทีมเรา)
 *
 * Script Properties ที่ต้องตั้ง (Project Settings > Script Properties):
 *   JIRA_BASE   เช่น https://yourteam.atlassian.net
 *   JIRA_EMAIL  อีเมลบัญชี Jira
 *   JIRA_TOKEN  API Token ของ Jira (ห้ามใส่ในโค้ดหรือขึ้น Git)
 *
 * หมายเหตุ: endpoint และชื่อฟิลด์ของ Jira เปลี่ยนได้ ต้องทดสอบกับ Jira ของคุณก่อนใช้จริง
 * (ฉันยังไม่ได้รันกับ Jira จริง)
 */

function syncAll() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return; // กันรันซ้อน
  try {
    syncJira();
    refreshAiSummary();
  } finally {
    lock.releaseLock();
  }
}

function syncJira() {
  var props = PropertiesService.getScriptProperties();
  var base = props.getProperty('JIRA_BASE');
  var email = props.getProperty('JIRA_EMAIL');
  var token = props.getProperty('JIRA_TOKEN');
  if (!base || !email || !token) throw new Error('ยังไม่ได้ตั้ง JIRA_BASE / JIRA_EMAIL / JIRA_TOKEN ใน Script Properties');

  var cfg = getConfig_();
  var keys = String(cfg.JiraProjectKeys || '').split(',').map(function (s) { return s.trim(); }).filter(String);
  if (!keys.length) throw new Error('Config.JiraProjectKeys ว่างอยู่ (ใส่ Project Key ของทีมเรา)');

  var sh = ss_().getSheetByName(TAB.TASKS);
  var firstRun = sh.getLastRow() < 2;
  var lookback = firstRun ? 365 : num_(cfg.JiraLookbackDays, 7);
  var jql = 'project in (' + keys.map(function (k) { return '"' + k + '"'; }).join(',') + ') AND updated >= -' + lookback + 'd ORDER BY updated DESC';

  var issues = fetchIssues_(base, email, token, jql);
  upsertTasks_(sh, issues.map(toTaskRow_));
  Logger.log('ดึง ' + issues.length + ' task จาก Jira');
}

function fetchIssues_(base, email, token, jql) {
  var auth = 'Basic ' + Utilities.base64Encode(email + ':' + token);
  var fields = 'summary,project,issuetype,assignee,duedate,status,labels,created,updated,timeoriginalestimate';
  var out = [], nextToken = '', guard = 0;
  do {
    var url = base + '/rest/api/3/search/jql?jql=' + encodeURIComponent(jql) +
      '&fields=' + fields + '&maxResults=100' + (nextToken ? '&nextPageToken=' + encodeURIComponent(nextToken) : '');
    var res = UrlFetchApp.fetch(url, { headers: { Authorization: auth, Accept: 'application/json' }, muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw new Error('Jira ตอบ ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
    var body = JSON.parse(res.getContentText());
    out = out.concat(body.issues || []);
    nextToken = body.nextPageToken || '';
    guard++;
  } while (nextToken && guard < 50);
  return out;
}

function toTaskRow_(issue) {
  var f = issue.fields || {};
  var labels = (f.labels || []).map(function (l) { return String(l).toLowerCase(); });
  var type = 'Planned';
  if (f.issuetype && /bug/i.test(f.issuetype.name)) type = 'Bug';
  else if (labels.indexOf('ad-hoc') > -1 || labels.indexOf('adhoc') > -1) type = 'Ad-hoc';
  else if (labels.indexOf('issue') > -1) type = 'Issue';

  var statusName = f.status ? f.status.name : '';
  var blocked = /blocked/i.test(statusName) || labels.indexOf('blocked') > -1 || labels.indexOf('impediment') > -1;
  var status = /done|closed|resolved/i.test(statusName) ? 'Done' : /progress|review|testing/i.test(statusName) ? 'In Progress' : blocked ? 'Blocked' : 'To Do';

  return {
    Key: issue.key,
    Name: f.summary || '',
    Project: f.project ? f.project.name : '',
    Type: type,
    Owner: f.assignee ? f.assignee.displayName : '',
    Due: f.duedate ? new Date(f.duedate) : '',
    Status: status,
    Blocked: blocked ? 'Y' : 'N',
    Created: f.created ? new Date(f.created) : '',
    Updated: f.updated ? new Date(f.updated) : '',
    EstHours: f.timeoriginalestimate ? Math.round(f.timeoriginalestimate / 360) / 10 : ''
  };
}

/**
 * ใส่ลงชีตแบบ upsert ตาม Key
 * OrigDue: เก็บวัน due ครั้งแรกที่เห็น ไม่เขียนทับ ใช้คำนวณ "task ใน plan ที่เลื่อน"
 */
function upsertTasks_(sh, rows) {
  if (!rows.length) return;
  var head = HEADERS.Tasks;
  var last = sh.getLastRow();
  var existing = last > 1 ? sh.getRange(2, 1, last - 1, head.length).getValues() : [];
  var index = {};
  existing.forEach(function (r, i) { index[r[0]] = i; });

  rows.forEach(function (t) {
    var i = index[t.Key];
    if (i === undefined) {
      var row = head.map(function (h) { return h === 'OrigDue' ? t.Due : (t[h] === undefined ? '' : t[h]); });
      existing.push(row);
      index[t.Key] = existing.length - 1;
    } else {
      head.forEach(function (h, c) {
        if (h === 'OrigDue') { if (!existing[i][c]) existing[i][c] = t.Due; return; }
        if (t[h] !== undefined) existing[i][c] = t[h];
      });
    }
  });
  sh.getRange(2, 1, existing.length, head.length).setValues(existing);
}
