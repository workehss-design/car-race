ซิ่งหลบรถ - เกมแข่งคะแนนแบบ realtime

==============================
A) ขึ้นออนไลน์ถาวรด้วย Render (ฟรี, เล่นผ่านเน็ตซิมได้)
==============================
1. สมัคร/ล็อกอิน github.com -> New repository -> ตั้งชื่อ car-race -> Public -> Create
2. กด "uploading an existing file" แล้วลากไฟล์ทั้งหมดในโฟลเดอร์นี้ขึ้นไป
   (server.js, package.json, render.yaml, README.txt และโฟลเดอร์ public ทั้งโฟลเดอร์) -> Commit
3. สมัคร/ล็อกอิน render.com ด้วยบัญชี GitHub
4. New + -> Web Service -> เลือก repo car-race
   - Runtime: Node
   - Build Command: echo no build
   - Start Command: node server.js
   - Instance Type: Free
   - Environment Variables: ADMIN_KEY = รหัสล้างคะแนนที่ต้องการ
   -> Create Web Service แล้วรอจนขึ้น Live (2-3 นาที)
5. ได้ลิงก์ เช่น https://car-race-xxxx.onrender.com
   เปิด https://car-race-xxxx.onrender.com/board ขึ้นจอใหญ่ QR จะชี้ไปที่ลิงก์นี้เอง

ข้อควรรู้ (แพ็กเกจฟรี)
- ไม่มีคนใช้ 15 นาที เซิร์ฟเวอร์จะหลับ เปิดครั้งแรกรอราว 1 นาที
  -> เปิดหน้า /board ไว้ก่อนเริ่มงานสัก 5 นาที
- เซิร์ฟเวอร์หลับหรือรีสตาร์ตแล้ว คะแนนจะหาย (เหมาะกับแข่งในงานเดียว)

==============================
B) รันในเครื่องตัวเอง
==============================
ต้องมี Node.js 18 ขึ้นไป (ไม่ต้อง npm install)
1. เปิด Command Prompt ในโฟลเดอร์นี้:  node server.js
2. เปิดลิงก์ http://192.168.x.x:3000/board ที่ขึ้นบนจอ
3. ให้คนใช้เน็ตซิมเข้าได้: อีกหน้าต่างรัน
   cloudflared tunnel --url http://localhost:3000
   แล้วเปิด https://xxxx.trycloudflare.com/board แทน

ตั้งค่าเพิ่ม
- เปลี่ยนพอร์ต:      set PORT=8080 && node server.js
- รหัสล้างคะแนน:     set ADMIN_KEY=รหัสใหม่ && node server.js   (ค่าเริ่มต้น 1234)
