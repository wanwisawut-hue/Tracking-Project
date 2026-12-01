# Tracking Project: PM Dashboard (PETClub CRM Phase 1)

Dashboard ติดตามโครงการ เพื่อลดปัญหา Timeline Delay ตาม Proposal (หัวข้อ 6.3.2 Early Warning Triggers)
ดูอย่างเดียว ไม่แก้ข้อมูลกลับเข้า Jira · PM สะกิดผู้รับผิดชอบทางอีเมลได้คนเดียว

## Tech stack

| ส่วน | ใช้อะไร |
|---|---|
| ที่รัน | Google Apps Script (Web App) |
| ฐานข้อมูล | Google Sheets (ไฟล์เดียว แยกเป็นแท็บ) |
| ดึงข้อมูล | Apps Script + Jira REST API (ตั้งเวลาทุก 15 นาที) |
| หน้าจอ | **Alpine.js** (โครงหน้า) · **Chart.js** (กราฟ) · **Frappe Gantt** (Gantt) · **Day.js** (วันที่) |
| AI Summary | Google Gemini API (ส่งเฉพาะตัวเลขสรุป) พร้อมทางสำรองแบบแม่แบบประโยค |
| อีเมลสะกิด | MailApp (เช็กสิทธิ์ PM ที่ฝั่งเซิร์ฟเวอร์) |
| ส่งโค้ด | clasp (ไม่บังคับ) |

ไลบรารีหน้าจอโหลดจาก CDN (jsDelivr) โดยล็อกเลขเวอร์ชัน: alpinejs 3.14.9, chart.js 4.4.7, frappe-gantt 0.6.1, dayjs 1.11.13

## โครงสร้าง

```
Tracking-Project/
  apps-script/
    Index.html        หน้าจอทั้งหมด (Alpine + Chart.js + Frappe Gantt + Day.js)
                      มีส่วน Core (สูตรฝั่งหน้าจอ) และ demoData (ข้อมูลตัวอย่าง) ในไฟล์เดียวกัน
    Code.gs           จุดเข้า Web App + ปุ่มสะกิด (เช็กสิทธิ์ PM)
    Logic.gs          สูตรคำนวณฝั่งเซิร์ฟเวอร์ + สร้างข้อมูลให้หน้าจอ
    Jira.gs           ดึง task จาก Jira ลงชีต
    Ai.gs             AI Summary (Gemini) + ทางสำรองไม่ใช้ AI
    Maintenance.gs    ย้ายข้อมูลเก่าไป Archive + เก็บสรุปรายเดือน
    Setup.gs, Util.gs สร้างแท็บ/Trigger และตัวช่วย
    appsscript.json   ตั้งค่าโปรเจ็ค
  mockup/             ต้นแบบหน้าจอรุ่นเก่า (HTML ธรรมดา ข้อมูลตัวอย่าง) เก็บไว้อ้างอิง
  docs/               Spec ฉบับเต็ม และหัวข้อสำหรับเล่ม Proposal
  tests/              ทดสอบสูตร (npm test)
```

## ดูหน้าจอทันที (ไม่ต้องติดตั้งอะไร)

เปิดไฟล์ `apps-script/Index.html` ด้วยเบราว์เซอร์ จะเป็นโหมดข้อมูลตัวอย่าง (มีแถบเหลืองบอก) วันที่นับจากวันนี้ ข้อมูลจึงดูสดเสมอ
ต้องต่ออินเทอร์เน็ตเพราะโหลดไลบรารีจาก CDN ปุ่มสะกิดในโหมดนี้แค่แสดงข้อความ ไม่ส่งอีเมล

## ทดสอบสูตร

```
npm test
```

(หรือรัน `node tests/logic.test.js` และ `node tests/core.test.js`) ใช้ข้อมูลจำลอง ไม่ต้องใช้ Google

## ภาพรวมการทำงาน

Jira -> Apps Script (ทุก 15 นาที) -> Google Sheet -> Dashboard -> AI Summary / อีเมลสะกิด

- Instagantt: ยังไม่มีทางดึงอัตโนมัติที่ยืนยันแล้ว ให้ export CSV วางลงแท็บ `Phases` / `Projects` (ดู docs/dashboard-spec.md ข้อ 10)
- ข้อมูลเก่า: task ที่ Done เกิน 90 วันย้ายไปแท็บ `Archive` ทุกวันที่ 1 ของเดือน (ย้าย ไม่ลบ)

## ติดตั้งบน Google (ครั้งแรก)

1. สร้าง Google Sheet ใหม่ 1 ไฟล์ (เช่น `PM Dashboard Data`)
2. เมนู Extensions > Apps Script
3. สร้างไฟล์ตามโฟลเดอร์ `apps-script/` แล้ววางโค้ดลงไป (`.gs` เป็น Script, `Index.html` เป็น HTML)
   และเปิด "Show appsscript.json manifest file" แล้ววางเนื้อหาจาก `appsscript.json`
   (หรือใช้ clasp: คัดลอก `.clasp.json.example` เป็น `.clasp.json` ใส่ Script ID แล้วรัน `clasp push`)
4. รันฟังก์ชัน `setupAll` หนึ่งครั้ง (กดอนุญาตเมื่อถูกถาม) จะได้แท็บทั้งหมดและ Trigger
5. ใส่ข้อมูลในชีต
   - `Config`: ใส่ `JiraProjectKeys` (Project Key ของทีมเรา) และปรับค่าอื่นตามต้องการ
   - `Roles`: ใส่อีเมล PM และ role = `PM`
   - `Resources`: ชื่อ, role (QA ใช้คำว่า QA), อีเมล, ชั่วโมงทำงานต่อเดือน ชื่อต้องตรงกับ Assignee ใน Jira
   - `Projects`, `Phases`: ใส่จาก Instagantt
6. Project Settings > Script Properties เพิ่ม (ห้ามใส่ในโค้ด ห้ามขึ้น GitLab)

   | Key | ค่า |
   |---|---|
   | JIRA_BASE | เช่น `https://yourteam.atlassian.net` |
   | JIRA_EMAIL | อีเมลบัญชี Jira |
   | JIRA_TOKEN | API Token ของ Jira |
   | GEMINI_API_KEY | (ไม่บังคับ) ถ้าไม่ใส่ จะใช้สรุปแบบแม่แบบแทน |
   | SHEET_ID | (ใช้เมื่อ Web App หาชีตไม่เจอ) รหัสชีตจาก URL |

7. รัน `syncAll` หนึ่งครั้งเพื่อดึงข้อมูลรอบแรก
8. Deploy > New deployment > Web app
   - Execute as: **User accessing the web app**
   - Who has access: **Anyone with Google account**
   - ผู้ใช้ทุกคนต้องมีสิทธิ์ดูไฟล์ชีตด้วย (แชร์แบบ Viewer)
9. เปิดลิงก์ Web App

## สถานะ

| สถานะ | รายการ |
|---|---|
| ทำแล้ว และทดสอบด้วยข้อมูลจำลอง (`npm test` ผ่านทุกข้อ) | สูตรสถานะโปรเจ็ค, ป้ายความเสี่ยง, Allocation มี Buffer, Delay Rate, top risk, ลำดับความเร่งด่วน, สถิติรายเดือน, งานแทรก, คำเตือนรายคน, ข้อมูลสำหรับ Gantt |
| เขียนแล้ว **ยังไม่ได้ทดสอบกับของจริง** | การแสดงผลหน้าจอในเบราว์เซอร์ (Alpine/Chart.js/Gantt), การทำงานบน Apps Script, ดึง Jira, เรียก Gemini, ส่งอีเมลสะกิด, Trigger, ย้ายข้อมูลไป Archive |
| ยังไม่ได้ทำ | ตัวสลับ role ในโหมดตัวอย่าง, ดึง Instagantt อัตโนมัติ |
| ต้องตัดสินใจ | นิยาม "วันที่ล่าช้ารวม" (`Config.DelayMode`: `task` หรือ `project`), เกณฑ์ SoonDays / AtRiskPct / BufferPct |

## ไลบรารีบน Apps Script (ต้องตรวจก่อนใช้จริง)

- Alpine.js แบบมาตรฐานประเมินนิพจน์ในหน้าด้วยการรันโค้ดแบบไดนามิก ถ้า Apps Script บล็อก หน้าจะว่าง
  หน้าจะขึ้นข้อความแจ้งหลัง 6 วินาที ถ้าเจอปัญหานี้ ให้เปลี่ยนไปใช้ Alpine แบบ CSP (`@alpinejs/csp`) แล้วย้ายนิพจน์ยาว ๆ ในหน้าไปเป็นเมธอด
- ทดสอบเปิดหน้าผ่านลิงก์ Web App จริงก่อนเดโม และตรวจว่ากราฟกับ Gantt ขึ้น
- ถ้าองค์กรบล็อก CDN ภายนอก ให้ถามฝ่ายไอที หรือคัดลอกไฟล์ไลบรารีมาใส่เป็นไฟล์ HTML ในโปรเจ็คเอง

## ข้อควรระวัง

- Jira: ชื่อ endpoint และฟิลด์อาจต่างกันตามเวอร์ชัน ลองกับ Jira ของคุณก่อน และดูข้อผิดพลาดใน Executions
- Blocked: ระบบถือว่า task ติดปัญหาเมื่อสถานะ/ป้ายชื่อมีคำว่า Blocked หรือ Impediment ทีมต้องใช้ตามนี้
- ป้ายประเภทงาน: Bug = Issue Type, Ad-hoc / Issue = Label ถ้าไม่ติดป้าย งานแทรกจะถูกนับเป็น Planned
- Due เดิม (`OrigDue`): เก็บเมื่อเห็น task ครั้งแรก ถ้าเริ่มดึงช้า ข้อมูล "งานที่เลื่อน" จะไม่ครบ
- อีเมลสะกิดส่งจากบัญชีของ PM ที่กด โควตา Gmail ฟรีราว 100 ฉบับต่อวัน
- ค่า API Key และ Token เก็บใน Script Properties เท่านั้น ไฟล์ `.gitignore` กันข้อมูลจริงขึ้น Git
- ข้อความจาก Jira (ชื่อ task) แสดงด้วย `x-text` ของ Alpine ซึ่งไม่ตีความเป็น HTML จึงไม่เสี่ยงฝังโค้ดผ่านชื่อ task
