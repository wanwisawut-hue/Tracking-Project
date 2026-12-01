/**
 * Maintenance.gs: ดูแลข้อมูลไม่ให้บวม (รันเองทุกเดือน ตาม Trigger ใน Setup.gs)
 * หลักการ: ย้าย ไม่ลบ  task ที่ Done นานเกิน ArchiveDays ย้ายไปแท็บ Archive
 * และเก็บตัวเลขสรุปรายเดือนไว้ถาวรในแท็บ Snapshots
 *
 * ก่อนเปิดใช้ครั้งแรก: ทำสำเนาไฟล์ชีตเก็บไว้ 1 ชุด
 */

function monthlyMaintenance() {
  snapshotMonth_();
  archiveOldTasks_();
}

function archiveOldTasks_() {
  var cfg = getConfig_();
  var days = num_(cfg.ArchiveDays, 90);
  var ss = ss_();
  var sh = ss.getSheetByName(TAB.TASKS);
  var arc = ss.getSheetByName(TAB.ARCHIVE);
  if (sh.getLastRow() < 2) return;

  var head = HEADERS.Tasks;
  var all = sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues();
  var iStatus = head.indexOf('Status'), iUpd = head.indexOf('Updated');
  var cutoff = new Date(Date.now() - days * 86400000);

  var keep = [], move = [];
  all.forEach(function (r) {
    var upd = toDate_(r[iUpd]);
    (r[iStatus] === 'Done' && upd && upd < cutoff ? move : keep).push(r);
  });
  if (!move.length) return;

  // เขียน Archive ก่อน แล้วค่อยลบจาก Tasks (ถ้าเขียนไม่สำเร็จ ข้อมูลไม่หาย)
  arc.getRange(arc.getLastRow() + 1, 1, move.length, head.length).setValues(move);
  sh.getRange(2, 1, all.length, head.length).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, head.length).setValues(keep);
  Logger.log('ย้ายไป Archive ' + move.length + ' แถว');
}

function snapshotMonth_() {
  var d = getDashboardData();
  var tasks = readTab_(TAB.TASKS);
  var now = new Date();
  var m = now.getMonth(), y = now.getFullYear();
  var due = tasks.filter(function (t) { var x = toDate_(t.Due); return x && x.getMonth() === m && x.getFullYear() === y; });
  var unplanned = due.filter(function (t) { return t.Type !== 'Planned'; });
  ss_().getSheetByName(TAB.SNAPSHOTS).appendRow([y + '-' + ('0' + (m + 1)).slice(-2), due.length, unplanned.length, d.stats.delayRate]);
}
