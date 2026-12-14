# Neon Orders Explorer (`sample_orders`)

เว็บแอปสำหรับดูและรัน Read-Only SQL บนตาราง `public.sample_orders` ใน Neon (Lakebase Postgres) พร้อมใช้งานทั้งบน Desktop และ Mobile

## รันบนเครื่อง (Local)
1. คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า `DATABASE_URL` จาก Neon Console (เลือกแบบ Pooled)
2. ติดตั้งแพ็กเกจและรันเซิร์ฟเวอร์:
   ```bash
   npm install
   npm start
   ```
3. เปิด http://localhost:8766

## Deploy บน Vercel
- ตั้งค่า Environment Variable บน Vercel Project (`Settings → Environment Variables`) ชื่อ **`DATABASE_URL`** เป็น Postgres connection string ของ Neon (ไม่ต้องใช้ Neon Access Token แยก)
- ฟังก์ชัน `/api/query` ใน `api/query.js` จะเชื่อมต่อ Neon ฝั่งเซิร์ฟเวอร์โดยตรง
