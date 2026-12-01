/** Util.gs: ตัวช่วยอ่านชีต ตั้งค่า และวันที่ */

var TH_MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/**
 * Google Sheet หลัก: ใช้ชีตที่สคริปต์ผูกอยู่ (container-bound)
 * ถ้า Web App หาไม่เจอ ให้ตั้ง Script Property ชื่อ SHEET_ID เป็นรหัสชีตแทน
 */
function ss_() {
  var s = null;
  try { s = SpreadsheetApp.getActive(); } catch (e) { s = null; }
  if (s) return s;
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('หาไฟล์ Google Sheet ไม่เจอ: ตั้ง Script Property ชื่อ SHEET_ID');
  return SpreadsheetApp.openById(id);
}

/** อ่านแท็บเป็น array ของ object ตามหัวคอลัมน์ */
function readTab_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  var vals = sh.getDataRange().getValues();
  var head = vals[0];
  return vals.slice(1).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    var o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

/** อ่าน Config เป็น object (ตัวเลขจะถูกแปลงเป็น number ให้) */
function getConfig_() {
  var rows = readTab_(TAB.CONFIG);
  var c = {};
  rows.forEach(function (r) { c[r.Key] = r.Value; });
  return c;
}

function num_(v, dflt) {
  var n = Number(v);
  return isNaN(n) || v === '' ? dflt : n;
}

function toDate_(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function startOfDay_(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** จำนวนวันจาก a ถึง b (b - a) */
function daysBetween_(a, b) {
  return Math.round((startOfDay_(b) - startOfDay_(a)) / 86400000);
}

/** รูปแบบวันที่แบบไทยสั้น เช่น "4 พ.ย." */
/** วันที่เป็นข้อความ YYYY-MM-DD ('' ถ้าไม่มี) */
function iso_(d) {
  if (!d) return '';
  var m = d.getMonth() + 1, day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
}

function thShort_(d) {
  return d ? d.getDate() + ' ' + TH_MONTH[d.getMonth()] : '-';
}

function thLong_(d) {
  return d ? d.getDate() + ' ' + TH_MONTH[d.getMonth()] + ' ' + (d.getFullYear()) : '-';
}

/** อีเมลของคนที่เปิดหน้า (ว่างได้ ถ้า Google ไม่ส่งมา) */
function currentEmail_() {
  var e = '';
  try { e = Session.getActiveUser().getEmail(); } catch (x) { e = ''; }
  return (e || '').toLowerCase();
}

/** role ของอีเมลนี้จากแท็บ Roles ('' ถ้าไม่พบ) */
function roleOf_(email) {
  if (!email) return '';
  var rows = readTab_(TAB.ROLES);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].Email).toLowerCase() === email) return String(rows[i].Role);
  }
  return '';
}
