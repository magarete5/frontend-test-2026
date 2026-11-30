# บันทึกการตัดสินใจเชิงเทคนิค — Feature Flag Editor

เอกสารนี้อธิบายว่าทำอะไรไปบ้าง ตีความโจทย์อย่างไร และเหตุผลของการตัดสินใจหลัก ๆ โค้ดทั้งหมดอยู่ที่ `src/pages/code-challenge/feature-flag-form/your-codes/`

## วิธีรัน

```bash
pnpm install
pnpm dev      # http://localhost:3000 แล้วเข้าเมนู The Feature Flag Editor
pnpm test     # unit test และ component test (39 ข้อ)
pnpm lint     # ESLint ทั้งโปรเจกต์
pnpm build    # production build
```

## สิ่งที่ทำได้

- **ข้อมูล Flag:** ชื่อ คำอธิบาย สถานะเปิด/ปิด และชนิดของค่า (boolean, string, number, JSON)
- **Variations:** เพิ่ม/ลบได้ ช่องกรอกค่าเปลี่ยนตามชนิดของ flag
- **Targeting rules:** เพิ่ม/ลบ/ตั้งชื่อได้ ลากสลับลำดับได้ แต่ละ rule เลือก variation และเปอร์เซ็นต์ของผู้ใช้
- **ตัวสร้างเงื่อนไขแบบ recursive:** กลุ่มซ้อนกลุ่มได้ไม่จำกัดชั้น เลือก AND/OR และ NOT ต่อกลุ่ม ลากเงื่อนไขหรือกลุ่มสลับลำดับ และลากข้ามกลุ่มต่างชั้นได้
- **Validation ด้วย Zod ทุกระดับชั้น:** ข้อความบอกว่าผิดอะไรและต้องแก้อย่างไร หลังกดตรวจจะมีสรุปปัญหาทั้งหมด คลิกแล้วพาไปยังช่องที่ผิด
- **Live preview ด้วย Monaco:** แสดงไฟล์ flag ที่ได้ และ JSON Schema ของไฟล์นั้น คัดลอกและดาวน์โหลดได้
- รองรับโหมดสว่าง/มืด และจอแคบ

ค่าเริ่มต้นของฟอร์มคือ flag ตัวอย่างจาก `expected.json` ในหน้าโจทย์ และมีเทสต์ยืนยันว่า output ที่ได้ตรงกับไฟล์นั้นทั้งค่าและลำดับของ key

## โครงสร้างโค้ด

```
your-codes/
├── model/        ตรรกะล้วน ไม่มี React
│   ├── types.ts            ชนิดข้อมูลของ flag และต้นไม้เงื่อนไข
│   ├── operators.ts        ทะเบียน operator (แหล่งเดียวของ schema, serializer และ select)
│   ├── schema.ts           Zod schema ทั้งฟอร์ม รวมส่วน recursive
│   ├── query-serializer.ts ต้นไม้เงื่อนไข -> query string
│   ├── query-tree.ts       การย้ายโหนดในต้นไม้ (ใช้กับ drag & drop)
│   ├── variation-value.ts  แปลงและตรวจค่าตามชนิดของ flag
│   ├── output.ts           สถานะของฟอร์ม -> ไฟล์ flag และ JSON Schema
│   └── defaults.ts         factory ของข้อมูลทุกชิ้น
├── form/         ตัวเชื่อมกับ TanStack Form
│   ├── use-feature-flag-form.ts  ฟอร์มหนึ่งเดียว ผูก schema ที่นี่
│   ├── query-paths.ts            สร้างชื่อ field ของส่วน recursive
│   ├── use-query-group.ts        subscribe เฉพาะโครงสร้างของกลุ่ม
│   ├── form-issues.ts            อ่านผล validation
│   └── ...
└── components/   UI ล้วน
    ├── fields/          field component ที่ผูกกับฟอร์มผ่าน context
    ├── sections/        แต่ละส่วนของฟอร์ม
    ├── query-builder/   ตัวสร้างเงื่อนไขแบบ recursive
    ├── preview/         Monaco preview
    ├── status/          สรุป error และปุ่มท้ายฟอร์ม
    └── dnd/             ตัวห่อ dnd-kit
```

ทิศทางการพึ่งพาเป็นทางเดียว: `components` → `form` → `model` โดย `model` ไม่รู้จัก React หรือ TanStack Form จึงทดสอบได้ตรง ๆ การเพิ่ม operator ใหม่คือการเพิ่มหนึ่งบรรทัดใน `operators.ts`

## การตีความโจทย์

โจทย์มีจุดที่ไม่ชัดอยู่สี่จุด ผมเลือกดังนี้

1. **รูปแบบ output:** `expected.json` ในหน้าโจทย์กับ GoFeatureFlag ตัวจริงไม่ตรงกัน (เช่น `percentage: 50` เป็นตัวเลขเดี่ยว และ `group == 'beta'`) ผมยึด `expected.json` เพราะเกณฑ์ข้อ 4 ระบุว่า output ต้องตรงตาม requirements
   - operator ที่มีสัญลักษณ์ใช้สัญลักษณ์ (`==`, `!=`, `<`, `<=`, `>`, `>=`) ที่เหลือใช้คำแบบ GoFeatureFlag (`co`, `sw`, `ew`, `in`, `pr`) ตัวเชื่อมใช้ `and`, `or`, `not`
   - `percentage` คือสัดส่วนของผู้ใช้ที่เข้าเงื่อนไขและได้รับ variation นั้น
   - key เสริม (`name`, `disable`, `metadata.description`) จะถูกเขียนก็ต่อเมื่อมีข้อมูล ตามแนวทางของ GoFeatureFlag
2. **"Group & Role Management" ในเกณฑ์ข้อ 1:** ตีความว่าเป็น attribute ของผู้ใช้ในเงื่อนไข (เช่น `group`, `role`) ไม่ใช่ระบบสิทธิ์ของตัว editor ช่อง attribute จึงพิมพ์ชื่ออะไรก็ได้
3. **"แสดงผล JSON Schema" ในอีเมล:** หน้าโจทย์แสดง JSON ของ flag ผมจึงแสดงไฟล์ flag เป็นหลัก และเพิ่มแท็บ JSON Schema ที่สร้างจาก Zod ด้วย `z.toJSONSchema` เพื่อครอบคลุมการอ่านทั้งสองแบบ
4. **จำนวน flag:** editor นี้แก้ทีละหนึ่ง flag ส่วน output ยังครอบด้วย `flags` ตาม `expected.json`

## การตัดสินใจหลัก

### 1. ต้นไม้เงื่อนไขเป็น array ซ้อนกันจริงในฟอร์ม

กลุ่มหนึ่งมี `children` เป็น array ของเงื่อนไขหรือกลุ่ม ซ้อนได้ไม่จำกัด Zod ใช้ `z.lazy` อ้างตัวเอง และ component `QueryGroupEditor` เรียกตัวเอง

ข้อจำกัดที่เจอ: TanStack Form สร้างชื่อ field ที่เป็นไปได้ทั้งหมดจาก type ของข้อมูล (`DeepKeys`) เมื่อ type เป็น recursive ไม่สิ้นสุด TypeScript จะแจ้ง TS2589 ทางแก้คือให้ฟอร์มมอง `children` ใต้กลุ่มรากเป็น `unknown[]` (`FeatureFlagFormValues`) ส่วนข้อมูลจริงยังเป็นต้นไม้เต็มรูป และรวมการสร้างชื่อ field กับการ cast ทั้งหมดของส่วนนี้ไว้ในไฟล์เดียวคือ `form/query-paths.ts`

ทางเลือกที่ไม่ได้ใช้: เก็บโหนดแบบแบน (`Record<id, node>`) ซึ่ง type ไม่ recursive แต่โจทย์ระบุว่า Group ต้องเป็น Array และ Recursive

### 2. Validation: schema เดียว แหล่ง error เดียว

Zod schema ผูกกับฟอร์มที่เดียว (`validators.onChange`) ไม่มี field ไหนประกาศ validator เอง กฎข้ามช่อง (ชื่อ variation ซ้ำ, rule อ้าง variation ที่ถูกลบ, ค่าไม่ตรงชนิด) อยู่ใน `superRefine` และรายงานที่ช่องที่ผู้ใช้ต้องแก้

ทุกจุดที่แสดง error อ่านจาก error map ระดับฟอร์ม (`form.state.errorMap.onChange`) ทั้งข้อความใต้ช่อง สรุป error และป้ายสถานะ เหตุผลคือ TanStack Form ล้าง error ของ field เมื่อ field ถูก unmount ระหว่างทดสอบพบว่าหลังลากสลับลำดับ ป้ายสถานะขึ้น "Valid" ทั้งที่ยังมีช่องว่าง การอ่านจากแหล่งเดียวทำให้ทั้งสามจุดตรงกันเสมอ และมีเทสต์กันไว้

error จะแสดงเมื่อผู้ใช้แตะช่องนั้นแล้วหรือกดตรวจแล้วเท่านั้น ฟอร์มใหม่จึงไม่แดงทั้งหน้า

### 3. ลดการ re-render

- Component รากไม่ subscribe อะไรจาก store แต่ละ section เป็น `memo` และรับ `form` ที่ reference คงที่
- โหนดในต้นไม้รับแค่ `path` แต่ละ field subscribe เฉพาะค่าของตัวเอง พิมพ์ในเงื่อนไขหนึ่งจึง re-render เฉพาะ input นั้น
- กลุ่ม subscribe เฉพาะ "ลายเซ็นโครงสร้าง" ของลูก (id และชนิดตามลำดับ) จึง re-render เมื่อเพิ่ม ลบ หรือสลับลำดับเท่านั้น `mode="array"` อย่างเดียวไม่พอ เพราะตรวจแค่ความยาวของ array จึงไม่เห็นการสลับลำดับ
- ตัวเลือก variation ใน select ใช้ฟังก์ชันเปรียบเทียบเอง จึงไม่ re-render ตอนพิมพ์ค่าของ variation
- Preview ใช้ `form.Subscribe` ตามคำแนะนำในโจทย์ และ `useDeferredValue` ให้การพิมพ์มาก่อนการอัปเดต editor

### 4. Field ผูกกับ path ตลอดอายุ

โหนดในต้นไม้ใช้ `key` เป็น path เมื่อโหนดเปลี่ยนตำแหน่งจึงได้ field ชุดใหม่ ระหว่างทดสอบพบว่าถ้าปล่อยให้ field เดิมเปลี่ยนชื่อ จะมีจังหวะที่ render ด้วยค่าของตำแหน่งเก่า เช่น อ่าน `operator` จากตำแหน่งที่กลายเป็นกลุ่มไปแล้ว ทำให้หน้าจอล้ม

### 5. Drag & drop

ใช้ `@dnd-kit` (เพิ่มเป็น dependency) ตั้ง sensor ไว้ทั้ง pointer (เมาส์และจอสัมผัส) และคีย์บอร์ด ตรรกะการย้ายอยู่ในฟังก์ชันล้วน `moveNode` ซึ่งกันการลากกลุ่มเข้าไปในลูกหลานของตัวเอง และมี unit test ครอบ

### 6. Rule อ้าง variation ด้วย id

เปลี่ยนชื่อ variation แล้ว rule ที่ใช้อยู่ไม่พัง ชื่อจะถูกแปลงตอนสร้าง output

### 7. Monaco

โหลดแบบ lazy และเฉพาะฝั่ง browser (แยกเป็น chunk ของตัวเอง) ระหว่างรอ และตอน server render จะแสดง JSON เดียวกันเป็นข้อความธรรมดา

## สิ่งที่แก้นอก `your-codes`

- **`src/styles.css`:** template ประกาศสีของ shadcn เป็นตัวแปรธรรมดาบน `:root` ซึ่ง Tailwind v4 ไม่อ่าน class อย่าง `bg-card`, `border-border`, `text-muted-foreground` จึงไม่ถูกสร้าง และมีค่าสีเฉพาะตอนเลือกโหมดมืดเอง ผมเพิ่มบล็อก `@theme inline` กับค่าสีมาตรฐานของ shadcn (neutral) ทั้งสองโหมดต่อท้ายไฟล์ ของเดิมไม่ได้ลบ ผลข้างเคียงคือหน้าอื่นของ template แสดงสีและมุมโค้งตามที่ component ตั้งใจไว้
- **`src/components/ui/`:** เพิ่ม `label`, `textarea`, `native-select`, `switch`, `badge` ตามแนวทางของ shadcn
- **`src/lib/utils.ts`, `src/components/app-sidebar.tsx`:** แก้ import อย่างละบรรทัด เพื่อให้ `pnpm lint` และ `tsc` ผ่านทั้งโปรเจกต์
- **`vitest.config.ts`, `vitest.setup.ts`:** config แยกสำหรับเทสต์ เพราะ plugin ของ TanStack Start ทำให้ Vitest โหลด React สองชุดใน component test
- **`package.json`:** เพิ่ม `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`

## การทดสอบ

- `model/__tests__/model.test.ts` (30 ข้อ): serializer, การย้ายโหนด, การแปลงค่า, output เทียบกับ `expected.json`, และ schema รวมถึง error ในชั้นลึก
- `components/__tests__/feature-flag-editor.test.tsx` (9 ข้อ): ทดสอบผ่านหน้าจอจริงด้วย Testing Library เช่น สร้างกลุ่มซ้อนสามชั้นแล้วตรวจ query, error หลังกดตรวจ, และ error ที่ต้องไม่หายเมื่อ field ย้ายตำแหน่ง
- ทดสอบด้วยมือในเบราว์เซอร์: ลากสลับในกลุ่มเดียวกัน ลากข้ามกลุ่ม ลากสลับ rule โหมดสว่าง/มืด และจอแคบ

## ข้อจำกัดที่ทราบ

- การลากวางยังไม่มีเทสต์อัตโนมัติ ทดสอบด้วยเมาส์ในเบราว์เซอร์เท่านั้น ส่วนจอสัมผัสและคีย์บอร์ดเปิดใช้ไว้แต่ยังไม่ได้ทดสอบ
- หลังลากโหนดข้ามกลุ่ม สถานะ "แตะแล้ว" ของ field ยังอิงตาม path เดิม ช่องที่ยังไม่เคยแตะอาจแสดง error เร็วกว่าที่ควร
- ชนิดของค่าในเงื่อนไขเดาจากสิ่งที่พิมพ์: ตัวเลขและ `true`/`false` ไม่ใส่ quote ถ้าต้องการให้เป็นข้อความให้ครอบด้วย quote เช่น `"42"`
- ยังไม่รองรับ percentage rollout แบบหลาย variation และ progressive rollout ของ GoFeatureFlag เพราะ `expected.json` ไม่มีรูปแบบนี้
- Monaco โหลดจาก CDN ตามค่าเริ่มต้นของ `@monaco-editor/react` ถ้าไม่มีอินเทอร์เน็ต preview จะแสดงเป็นข้อความธรรมดาแทน
