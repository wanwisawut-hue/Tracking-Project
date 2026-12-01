# PM Dashboard (PETClub CRM Phase 1)

Dashboard ติดตามโครงการ เพื่อลดปัญหา Timeline Delay ตาม Proposal (หัวข้อ 6.3.2 Early Warning Triggers)
ดูอย่างเดียว ไม่แก้ข้อมูลกลับเข้า Jira · PM สะกิดผู้รับผิดชอบทางอีเมลได้คนเดียว

## โครงสร้าง

```
pm-dashboard/
  mockup/dashboard-ui-mockup.html   ต้นแบบหน้าจอ (ข้อมูลตัวอย่าง เปิดดูได้เลย ไม่ต้องติดตั้ง)
  apps-script/                      โค้ดที่ใช้จริง (ใส่ใน Google Apps Script)
    Index.html                      หน้าจอ = mockup + ส่วนเชื่อมข้อมูลจริง (ท้ายไฟล์)
    Code.gs                         จุดเข้า Web App + ปุ่มสะกิด (เช็กสิทธิ์ PM)
    Logic.gs                        สูตรคำนวณทั้งหมด
    Jira.gs                         ดึง task จาก Jira ลงชีต
    Ai.gs                           AI Summary (Gemini) + ทางสำรองแบบไม่ใช้ AI
    Maintenance.gs                  ย้ายข้อมูลเก่าไป Archive + เก็บสรุปรายเดือน
    Setup.gs, Util.gs               สร้างแท็บ/Trigger และตัวช่วย
    appsscript.json                 ตั้งค่าโปรเจ็ค
  docs/dashboard-spec.md            Spec ฉบับเต็ม
  docs/proposal-dashboard-section.md  หัวข้อ Dashboard สำหรับใส่เล่ม Proposal
  tests/logic.test.js               ทดสอบสูตรด้วยข้อมูลจำลอง (node tests/logic.test.js)
```

## ภาพรวมการทำงาน

Jira -> Apps Script (ทุก 15 นาที) -> Google Sheet -> Dashboard -> AI Summary / อีเมลสะกิด

- Instagantt: ยังไม่มีทางดึงอัตโนมัติที่ยืนยันแล้ว ให้ export CSV วางลงแท็บ `Phases` / `Projects` (ดู docs/dashboard-spec.md ข้อ 10)
- ข้อมูลเก่า: task ที่ Done เกิน 90 วันย้ายไปแท็บ `Archive` ทุกวันที่ 1 ของเดือน (ย้าย ไม่ลบ)

## ติดตั้ง (ครั้งแรก)

1. สร้าง Google Sheet ใหม่ 1 ไฟล์ (ตั้งชื่อ เช่น `PM Dashboard Data`)
2. เมนู Extensions > Apps Script
3. สร้างไฟล์ตามโฟลเดอร์ `apps-script/` แล้ววางโค้ดลงไป (ไฟล์ `.gs` เป็น Script, `Index.html` เป็น HTML)
   และเปิด "Show appsscript.json manifest file" แล้ววางเนื้อหาจาก `appsscript.json`
4. รันฟังก์ชัน `setupAll` หนึ่งครั้ง (กดอนุญาตเมื่อถูกถาม) จะได้แท็บทั้งหมดและ Trigger
5. ใส่ข้อมูลในชีต
   - `Config`: ใส่ `JiraProjectKeys` (Project Key ของทีมเรา) และปรับค่าอื่นตามต้องการ
   - `Roles`: ใส่อีเมล PM และ role = `PM`
   - `Resources`: ชื่อ, role, อีเมล, ชั่วโมงทำงานต่อเดือน (ชื่อต้องตรงกับ Assignee ใน Jira)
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

## สิ่งที่ทำแล้ว / ยังไม่ได้ทำ

| สถานะ | รายการ |
|---|---|
| ทำแล้ว และทดสอบตรรกะด้วยข้อมูลจำลอง | สูตรสถานะโปรเจ็ค, ป้ายความเสี่ยง, Allocation แบบมี Buffer, Delay Rate, จัด top risk |
| เขียนแล้ว **ยังไม่ได้ทดสอบกับของจริง** | ดึง Jira, เรียก Gemini, ส่งอีเมลสะกิด, Trigger, ย้ายข้อมูลไป Archive, การแสดงผลใน Apps Script |
| ยังเป็นข้อมูลตัวอย่างในหน้าจอ | หน้ารายเดือน และหน้า Overview Resource (มีป้ายบอกบนหน้า) |
| ยังไม่ได้ทำ | ตัวสลับ role ใน mockup, รวมหน้ารายโปรเจ็คกับ Detail, ดึง Instagantt อัตโนมัติ, ผูกตัวเลือกเดือน |
| ต้องตัดสินใจ | นิยาม "วันที่ล่าช้ารวม" (ตั้งที่ `Config.DelayMode`: `task` หรือ `project`), เกณฑ์ SoonDays / AtRiskPct / BufferPct |

## ข้อควรระวัง

- Jira: ชื่อ endpoint และฟิลด์อาจต่างกันตามเวอร์ชัน ลองกับ Jira ของคุณก่อน และดูข้อผิดพลาดใน Executions
- Blocked: ระบบถือว่า task ติดปัญหาเมื่อสถานะ/ป้ายชื่อมีคำว่า Blocked หรือ Impediment ทีมต้องใช้ตามนี้
- ป้ายประเภทงาน: Bug = Issue Type, Ad-hoc / Issue = Label ถ้าทีมไม่ติดป้าย งานแทรกจะถูกนับเป็น Planned
- Due เดิม (`OrigDue`): เก็บเมื่อเห็น task ครั้งแรก ถ้าเริ่มดึงช้า ข้อมูล "งานที่เลื่อน" จะไม่ครบ
- อีเมลสะกิดส่งจากบัญชีของ PM ที่กด โควตา Gmail ฟรีราว 100 ฉบับต่อวัน
- ค่า API Key และ Token เก็บใน Script Properties เท่านั้น
- Web App ที่ Execute as ผู้เปิดหน้า ทำให้ Google ส่งอีเมลผู้ใช้มาให้ตรวจสิทธิ์ได้ ถ้ายังได้อีเมลว่าง ให้ตรวจการตั้งค่า Deploy

## ขึ้น GitLab (ไม่บังคับ)

เก็บโค้ดเป็นเวอร์ชันได้ ห้ามใส่ข้อมูลจริงหรือ Token ในไฟล์ที่ขึ้น
ใช้ `clasp` (เครื่องมือของ Google) ส่งโค้ดระหว่างเครื่องกับ Apps Script ได้ ดู `.clasp.json.example`
