/**
 * Ai.gs: AI Summary
 *
 * หลักการ: ระบบคำนวณตัวเลขเอง ส่งให้ AI แค่ตัวเลขสรุป (ไม่ส่งข้อมูลดิบ ไม่ส่งข้อมูลลูกค้า)
 * AI ทำหน้าที่เรียบเรียงเท่านั้น และเรียกเฉพาะเมื่อตัวเลขเปลี่ยนจากรอบก่อน (ประหยัดค่าใช้จ่าย)
 *
 * Script Properties: GEMINI_API_KEY (ห้ามใส่ในโค้ดหรือขึ้น Git)
 * ถ้าไม่มี key หรือเรียก AI ไม่สำเร็จ จะใช้ข้อความจากแม่แบบ (ไม่ใช้ AI) แทน
 */

function refreshAiSummary() {
  var d = getDashboardData();
  var facts = buildFacts_(d);
  var hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(facts)));

  var sh = ss_().getSheetByName(TAB.AI);
  var last = sh.getLastRow() > 1 ? sh.getRange(sh.getLastRow(), 1, 1, 3).getValues()[0] : null;
  if (last && last[1] === hash) return; // ตัวเลขไม่เปลี่ยน ไม่ต้องสรุปใหม่

  var text = '';
  try { text = callGemini_(facts); } catch (e) { Logger.log('Gemini ล้มเหลว: ' + e.message); }
  if (!text) text = templateSummary_(facts);
  sh.appendRow([new Date(), hash, text]);
}

/** ตัวเลขสรุปที่ส่งให้ AI (ไม่มีชื่อลูกค้า ไม่มีข้อมูลส่วนบุคคลนอกจากชื่อทีมงานที่จำเป็น) */
function buildFacts_(d) {
  var projects = Object.keys(d.PROJ).map(function (n) {
    var p = d.PROJ[n];
    return { name: n, status: p.lb, progressPct: p.pct, delayRatePct: p.dr };
  });
  var overloaded = Object.keys(d.devs).filter(function (n) { return d.devs[n].alloc > 100; })
    .map(function (n) { return { name: n, allocationPct: d.devs[n].alloc }; });
  return {
    date: d.todayText,
    projectCount: d.stats.projects,
    overdueTasks: d.stats.late,
    timelineDelayRatePct: d.stats.delayRate,
    projects: projects,
    overloadedPeople: overloaded,
    topRiskTasks: d.topRisks.map(function (r) { return { task: r.n, project: r.proj, owner: r.own, note: r.note }; })
  };
}

function callGemini_(facts) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) return '';
  var model = getConfig_().GeminiModel || 'gemini-2.5-flash-lite';
  var prompt =
    'คุณเป็นผู้ช่วยสรุปสถานะโครงการให้ PM เขียนเป็นภาษาไทย กระชับ ใช้เฉพาะตัวเลขที่ให้มา ห้ามเดาตัวเลขเพิ่ม\n' +
    'รูปแบบ 3 ส่วน:\n1) ภาพรวม (1-2 ประโยค)\n2) เหตุหลักของความเสี่ยง\n3) สิ่งที่ควรตัดสินใจสัปดาห์นี้ (ข้อสั้น ๆ)\n\n' +
    'ข้อมูล JSON:\n' + JSON.stringify(facts);
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
  var body = JSON.parse(res.getContentText());
  var parts = body.candidates && body.candidates[0] && body.candidates[0].content && body.candidates[0].content.parts;
  return parts && parts[0] && parts[0].text ? String(parts[0].text).trim() : '';
}

/** ทางสำรองที่ไม่ใช้ AI: เติมตัวเลขลงแม่แบบประโยค */
function templateSummary_(f) {
  var bad = f.projects.filter(function (p) { return p.status !== 'On Track'; });
  var lines = [];
  lines.push('ภาพรวม: ' + f.projectCount + ' โปรเจ็ค มี ' + bad.length + ' โปรเจ็คที่ต้องจับตา, task เลยกำหนด ' + f.overdueTasks + ' งาน, Timeline Delay Rate ' + f.timelineDelayRatePct + '%');
  if (bad.length) lines.push('โปรเจ็คเสี่ยง: ' + bad.map(function (p) { return p.name + ' (' + p.status + ')'; }).join(', '));
  if (f.overloadedPeople.length) lines.push('คนที่งานเกินกำลัง: ' + f.overloadedPeople.map(function (p) { return p.name + ' ' + p.allocationPct + '%'; }).join(', '));
  if (f.topRiskTasks.length) lines.push('งานที่ควรตามก่อน: ' + f.topRiskTasks.map(function (t) { return t.task + ' (' + t.owner + ', ' + t.note + ')'; }).join('; '));
  return lines.join('\n');
}
