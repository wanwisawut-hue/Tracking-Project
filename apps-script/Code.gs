/**
 * Code.gs: จุดเข้าของ Web App และปุ่มสะกิด
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('PM Dashboard')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * ปุ่มสะกิด: เฉพาะ role PM ในแท็บ Roles ส่งอีเมลหาผู้รับผิดชอบ
 * เช็กสิทธิ์ที่ฝั่งนี้เสมอ (การซ่อนปุ่มบนหน้าจอไม่ใช่การป้องกันจริง)
 */
function nudge(taskName, ownerName) {
  var email = currentEmail_();
  if (!email || roleOf_(email) !== 'PM') {
    return { ok: false, message: 'เฉพาะ PM เท่านั้นที่สะกิดได้' };
  }
  var cfg = getConfig_();
  var task = readTab_(TAB.TASKS).filter(function (t) {
    return t.Name === taskName && t.Owner === ownerName && t.Status !== 'Done';
  })[0];
  if (!task) return { ok: false, message: 'ไม่พบ task นี้ (อาจเสร็จแล้ว)' };

  var owner = readTab_(TAB.RESOURCES).filter(function (r) { return r.Name === ownerName; })[0];
  if (!owner || !owner.Email) return { ok: false, message: 'ไม่มีอีเมลของ ' + ownerName + ' ในแท็บ Resources' };

  // กันสะกิดซ้ำ task เดิมในช่วงเวลาที่กำหนด
  var props = PropertiesService.getScriptProperties();
  var k = 'nudge:' + task.Key;
  var last = Number(props.getProperty(k) || 0);
  var wait = num_(cfg.NudgeCooldownHours, 24) * 3600000;
  if (Date.now() - last < wait) return { ok: false, message: 'สะกิด task นี้ไปแล้ว รอสักพักค่อยสะกิดใหม่' };

  var url = ScriptApp.getService().getUrl();
  MailApp.sendEmail({
    to: String(owner.Email),
    subject: 'เตือน: งาน "' + task.Name + '" เสี่ยงล่าช้า',
    body: 'สวัสดี ' + ownerName + '\n\nPM สะกิดให้ตรวจสอบงาน "' + task.Name + '" (' + task.Project + ')\n' +
      'กำหนดส่ง: ' + thLong_(toDate_(task.Due)) + '\nสถานะ: ' + task.Status + '\n\nดู Dashboard: ' + url + '\n'
  });
  props.setProperty(k, String(Date.now()));
  return { ok: true, message: 'ส่งเมลเตือนไปหา ' + ownerName + ' แล้ว' };
}
