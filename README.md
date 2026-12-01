# QuizPop! — Game-Based Learning Platform

แพลตฟอร์มการเรียนรู้แบบเกม (Quiz, True/False, Poll) แบบเรียลไทม์ผ่านรหัส PIN และ QR Code พร้อมระบบคิดคะแนนตามความเร็ว + Answer Streak, เสียงประกอบ และรองรับ 2 ภาษา (TH / EN) + PWA

---

## การรันบนเครื่องตัวเอง (Local)

```bash
npm install
npm run build
npm start
```

เปิดเบราว์เซอร์ที่ `http://localhost:3000` (หรือรัน `npm run dev` สำหรับโหมดพัฒนาที่ `http://localhost:5173`)

---

## วิธี Deploy ขึ้น Cloud ให้คนอื่นเล่นได้ 24 ชม.

### ขั้นตอนที่ 1: นำโค้ดขึ้น GitHub

```bash
git init
git add .
git commit -m "Initial QuizPop release"
git branch -M main
git remote add origin https://github.com/<USERNAME>/<REPO>.git
git push -u origin main
```

---

### ขั้นตอนที่ 2A: Deploy บน Render.com (แนะนำ — มีแผนฟรี)

1. เข้าสู่ระบบ [render.com](https://render.com) ด้วยบัญชี GitHub
2. กด **New +** -> เลือก **Blueprint** (หรือ **Web Service**) แล้วเลือก Repo ของคุณ
   - หากใช้ **Blueprint**: Render จะอ่านไฟล์ `render.yaml` และตั้งค่าให้ทั้งหมดอัตโนมัติ
   - หากสร้าง **Web Service** เอง:
     - **Build Command:** `npm install && npm run build`
     - **Start Command:** `npm start`
     - **Health Check Path:** `/api/health`
     - **Environment Variable:** `NODE_VERSION` = `22.15.0`
3. กด **Deploy** รอประมาณ 2–3 นาที จะได้ URL เช่น `https://quizpop.onrender.com`

> **หมายเหตุ (Render Free Tier):** ระบบไฟล์จะถูกรีเซ็ตเมื่อเซิร์ฟเวอร์หลับหรือรีสตาร์ท (ข้อมูลจะรีเซ็ตกลับเป็นชุดคำถามตัวอย่าง 3 ชุด) สามารถใช้ปุ่ม **Export / Import JSON** หน้าแรกเพื่อเก็บและนำเข้าชุดคำถามได้ตลอดเวลา หรือหากต้องการเก็บถาวรให้เพิ่ม Persistent Disk และตั้งค่า `DATA_DIR` / `UPLOADS_DIR`

---

### ขั้นตอนที่ 2B: Deploy บน Railway.app

1. เข้าสู่ระบบ [railway.app](https://railway.app) ด้วยบัญชี GitHub
2. กด **New Project** -> **Deploy from GitHub repo** -> เลือก Repo ของคุณ
3. Railway จะตรวจจับ `Dockerfile` และ Build + Start ให้อัตโนมัติ
4. ไปที่ **Settings -> Networking -> Generate Domain** เพื่อรับลิงก์สาธารณะ
5. *(ตัวเลือกแนะนำสำหรับเก็บข้อมูลถาวร)* เพิ่ม **Volume** เช่น mount ที่ `/app/storage` แล้วตั้ง Environment Variables:
   - `DATA_DIR=/app/storage/data`
   - `UPLOADS_DIR=/app/storage/uploads`
