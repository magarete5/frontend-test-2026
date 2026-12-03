# บันทึกการตัดสินใจเชิงเทคนิค — Feature Flag Editor

flag ตัวอย่างให้ output ตรงกับ `expected.json` ของโจทย์ทั้งค่าและลำดับ key เทสต์ 213 ข้อ, `tsc`, ESLint และ build ผ่าน ทั้งบนเครื่องที่พัฒนาและบนสำเนาที่ติดตั้งใหม่ด้วย `pnpm install --frozen-lockfile`

สิ่งที่ควรรู้ก่อนตรวจมีสองเรื่อง ทั้งสองอยู่ใน "การตีความโจทย์":

1. `expected.json` ต่างจากไฟล์ที่ GoFeatureFlag ตัวจริงโหลดได้สามจุด แท็บ `flags.json` เขียนตามโจทย์ และมีแท็บ `GO Feature Flag` สำหรับรูปแบบของจริง
2. "Group & Role Management" ในเกณฑ์ข้อ 1 ทำทั้งสองความหมาย: rule กำหนดเป้าหมายตาม role ได้ (`role == 'admin'`) และมีแผงกำหนดสิทธิ์ของแต่ละ role ใน editor

โค้ดคำตอบอยู่ที่ `src/pages/code-challenge/feature-flag-form/your-codes/`

## วิธีรัน

ใช้ pnpm (`package-lock.json` ของ template ไม่ได้อัปเดตตาม `package.json`)

```bash
pnpm install
pnpm dev                 # http://localhost:3000/code-challenge/feature-flag-form
pnpm test
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

## การตีความโจทย์

**1. รูปแบบ output** ตรวจกับ JSON schema (`.schema/flag-schema.json`) และ grammar ของ query ใน repo ของ GoFeatureFlag ยังไม่ได้โหลดเข้า relay proxy จริง

| จุด                   | `expected.json`           | GoFeatureFlag                               |
| :-------------------- | :------------------------ | :------------------------------------------ |
| ระดับบนสุด            | ครอบด้วย `flags`          | ชื่อ flag อยู่ระดับบนสุด                    |
| `percentage` ของ rule | ตัวเลข คู่กับ `variation` | object ของ variation → เปอร์เซ็นต์ เท่านั้น |
| string ใน query       | `'beta'`                  | `"beta"`                                    |

เกณฑ์ข้อ 4 ให้คะแนนตามความตรงกับ requirement แท็บ `flags.json` จึงเป็นคำตอบหลัก แท็บ `GO Feature Flag` เขียน flag ชุดเดียวกันโดยแก้สามจุดนี้ rule ที่เสิร์ฟ variation เดียวให้ผู้ใช้บางส่วนไม่มีความหมายใน GoFeatureFlag ค่านั้นจึงถูกตัดออก และหน้าจอบอกไว้ใต้แท็บ ทุกอย่างที่ `expected.json` ไม่ได้แสดง (rollout, `trackEvents`, `disable`, `version`, `metadata`) ใช้รูปแบบของ GoFeatureFlag ทั้งสองแท็บ

**2. "Group & Role Management"** หน้าโจทย์ (`assignment.tsx`) ใช้หัวข้อ "Group" กับ "Rule" ในตำแหน่งเดียวกับที่ README เขียน "Role" และทั้งโจทย์ไม่มีโมเดลผู้ใช้หรือสิทธิ์ ข้อความนี้จึงอ่านได้สองแบบ งานนี้ทำทั้งสองแบบ

- **Role ในเงื่อนไขของ rule:** ตัวสร้างเงื่อนไขซ้อนกลุ่มได้ ช่อง Attribute แนะนำ `group` และ `role` และเมื่อ attribute เป็น `role` ช่อง Value แนะนำชื่อ role ที่กำหนดไว้ในแผง Roles ถ้าพิมพ์ชื่อ role ที่ไม่มีในแผง ช่องจะขึ้นข้อความเตือน แต่ยังเขียนลงไฟล์ได้ เพราะ role อาจมาจากระบบอื่น
- **Role ในฐานะสิทธิ์:** ตอบคำว่า "การกำหนดสิทธิ์ (Roles)" ในเกณฑ์ข้อ 1 ตรงตัว แผง "Roles and permissions" กำหนด role และสิทธิ์สี่อย่างของแต่ละ role ได้ คือ แก้ flag, เพิ่ม/ลบ flag (รวม Reset), export และจัดการ role ตัวเลือก "Preview the editor as" สลับ role ที่ใช้งาน แล้ว editor ล็อกตามสิทธิ์ทันที ค่าเริ่มต้นคือ admin (ทุกสิทธิ์), editor (แก้และ export) และ viewer (export อย่างเดียว)

role ไม่ได้ถูกเขียนลงไฟล์ flag เพราะ `expected.json` และ GoFeatureFlag ไม่มีที่ให้เก็บ output จึงยังตรงกับโจทย์ การจำกัดสิทธิ์ทำที่หน้าจอเท่านั้น ระบบจริงต้องตรวจสิทธิ์ซ้ำที่ฝั่ง server และ role ยังไม่ถูกบันทึกข้าม session

ชื่อ role ตรวจด้วย Zod (`rolesSchema` ใน `model/access.ts`) แบบเดียวกับ flag เมื่อ role แก้ flag ไม่ได้ editor บอกเหตุผลไว้เหนือฟอร์ม และลากวางก็ถูกปิดด้วย แผง role อยู่นอกฟอร์มของ flag กด Enter ในชื่อ role จึงไม่ไปตรวจไฟล์ flag

การล็อกใช้ `<fieldset disabled>` ครอบส่วนของ flag ช่องทุกช่องข้างในจึงถูกปิดพร้อมกันโดยไม่ต้องแก้ field ทีละตัว และไม่เพิ่มการ render

**3. "แสดงผล JSON Schema" ในอีเมล** หน้าโจทย์แสดง JSON ของ flag ผมจึงแสดงไฟล์ flag เป็นหลัก และเพิ่มแท็บ JSON Schema ที่สร้างจาก Zod ด้วย `z.toJSONSchema`

## สิ่งที่ทำได้

field และลำดับของ section ทำตาม [GoFeatureFlag Editor](https://gofeatureflag.org/editor) โดยเทียบกับ source ของ editor (`website/src/components/editor/`)

| ของ GoFeatureFlag                                   | ใน editor นี้                                                                                                                   |
| :-------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| Flag name, Flag type, Version, Track event          | มีครบ                                                                                                                           |
| Disable                                             | สวิตช์ Enabled ตามคำในโจทย์                                                                                                     |
| Variations                                          | เพิ่ม/ลบได้ ช่องกรอกค่าเปลี่ยนตามชนิดของ flag                                                                                   |
| Targeting rules ชื่อเริ่มต้น "Rule N"               | เหมือนกัน และลากสลับลำดับได้                                                                                                    |
| ตัวสร้างเงื่อนไข: AND/OR, +Rule, +Group             | กลุ่มซ้อนได้ไม่จำกัดชั้น ลากข้ามกลุ่มได้ มี NOT ต่อกลุ่ม ปุ่มชื่อ "Condition" เพราะหน้านี้ใช้คำว่า rule กับ targeting rule แล้ว |
| Serve: select เดียวรวม variation กับ rollout สองแบบ | เหมือนกัน ทั้งใน rule และ default rule                                                                                          |
| Metadata, Add another flag                          | มี flag เป็นแท็บ เพิ่ม/ลบได้                                                                                                    |
| Format: YAML, JSON, TOML                            | เฉพาะ JSON ตามที่โจทย์กำหนด                                                                                                     |

ส่วนที่เพิ่มจากต้นแบบ: Description (โจทย์สั่ง เขียนลง `metadata.description`), ปุ่ม `Validate file` ที่แสดงรายการปัญหาและคลิกไปยังช่องได้, ปุ่มคัดลอกและดาวน์โหลด (ปิดเมื่อไฟล์ยังมีปัญหา) ส่วนที่ต่างโดยตั้งใจ: flag และ variation เริ่มต้นตาม `expected.json` และเปอร์เซ็นต์ของ rollout ต้องรวมได้ 100 พอดี

## โครงสร้างโค้ด

```
your-codes/
├── model/        ตรรกะล้วน import ได้แค่ zod
│   schema.ts (Zod), operators.ts (ทะเบียน operator), query-serializer.ts,
│   query-tree.ts (ย้ายโหนด), output.ts (ไฟล์สองรูปแบบ + schema ของไฟล์),
│   percentage.ts, variation-value.ts, rollout-date.ts, defaults.ts, types.ts
├── form/         ฟอร์ม, field component และ helper ของ TanStack Form
│   use-feature-flag-form.ts, validate-editor.ts, revealed-fields.ts,
│   array-actions.ts, query-paths.ts, form-issues.ts, fields/, ...
├── components/   หน้าจอ: sections/, query-builder/, preview/, status/, flags/, access/
└── __tests__/architecture.test.ts
```

ทิศทางการพึ่งพาเป็นทางเดียว `components` → `form` → `model` และมีเทสต์บังคับ เพราะ ESLint ของ template ปิดกฎ `import/no-cycle`

- การเพิ่ม operator คือการเพิ่มหนึ่งรายการใน `model/operators.ts` ซึ่ง schema, serializer และ select อ่านจากที่เดียวกัน
- field component อยู่ใน `form/fields` ทั้งที่มี JSX เพราะ `createFormHook` ต้องรับ component เหล่านี้ตอนสร้างฟอร์ม ถ้าวางไว้ใน `components` ชั้น `form` จะต้อง import ชั้นที่อยู่เหนือตัวเอง
- มี Zod schema สองตัว: `editorSchema` ตรวจสิ่งที่ผู้ใช้กรอก และ `flagFileSchema` บรรยายไฟล์ที่ได้ ซึ่งเป็นที่มาของแท็บ JSON Schema

## การตัดสินใจหลัก

### 1. ต้นไม้เงื่อนไขเป็น array ซ้อนกันจริงในฟอร์ม

กลุ่มหนึ่งมี `children` เป็น array ของเงื่อนไขหรือกลุ่ม Zod ใช้ `z.lazy` อ้างตัวเอง และ `QueryGroupEditor` เรียกตัวเอง ข้อจำกัดที่เจอคือ TanStack Form สร้างชื่อ field จาก type ของข้อมูล (`DeepKeys`) ซึ่งแจ้ง TS2589 กับ type ที่ recursive ไม่สิ้นสุด ทางแก้คือให้ฟอร์มมอง `children` ใต้กลุ่มรากเป็น `unknown[]` และรวมการสร้างชื่อ field กับการ cast ของส่วนนี้ไว้ในไฟล์เดียว (`form/query-paths.ts`) ทางเลือกที่ไม่ได้ใช้คือเก็บโหนดแบบแบน เพราะโจทย์ระบุว่า Group ต้องเป็น Array และ Recursive

### 2. Validation: ตรวจที่เดียว อ่าน error จากที่เดียว

`form/validate-editor.ts` รัน `editorSchema` แล้วคืนปัญหาทั้งหมดเป็น error ระดับฟอร์มหนึ่งก้อน (ชื่อ field → ข้อความ) ทุกจุดที่แสดงปัญหา คือข้อความใต้ช่อง รายการปัญหา ป้ายสถานะ และจุดแดงบนแท็บ flag เลือกข้อความของตัวเองจากก้อนนี้

เหตุผลที่ไม่ส่ง schema ให้ TanStack Form ตรง ๆ: มันจะใส่ issue ลงใน state ของแต่ละ field เป็น array ชุดใหม่ทุกรอบ ช่องที่มีปัญหาจึง re-render ทุกครั้งที่พิมพ์ที่ใดก็ตาม และ error ที่เก็บกับ field หายเมื่อ field ถูก unmount (บั๊กที่เจอ: หลังลากสลับลำดับ ป้ายขึ้น Valid ทั้งที่ยังมีช่องว่าง)

กฎข้ามช่องอยู่ใน `superRefine` และรายงานที่ช่องที่ต้องแก้ ชื่อที่ซ้ำกันรายงานทุกช่องที่ใช้ชื่อนั้น

### 3. เมื่อไรจึงแสดงข้อความ (`form/revealed-fields.ts`)

schema ตรวจทั้งฟอร์มทุกครั้ง ช่องที่ยังไม่ถูกแตะจึงมีปัญหาได้ ข้อความใต้ช่องแสดงเมื่อช่องถูกแตะ หรือเมื่อ `Validate file` (หรือป้าย `N problems`) ระบุช่องนั้น การใช้สถานะ "submit แล้ว" ทั้งฟอร์มไม่ได้ เพราะแถวที่เพิ่มหลังจากนั้นจะแดงก่อนถูกแตะ

สองอย่างนี้ผูกกับชื่อ field ซึ่งคือตำแหน่ง การลบหรือย้ายสมาชิกของ array ทำให้ช่องรอบข้างได้ชื่อใหม่ โมดูลนี้จึงเก็บชื่อไว้เองและเปลี่ยนชื่อตาม ทั้งตอนลบ ตอนสลับ rule และตอนลากโหนดในต้นไม้ (จับคู่ด้วย id ของโหนด) มีสามกรณีที่แสดงทันทีเพราะเป็นผลของสิ่งที่ผู้ใช้เพิ่งทำ: กลุ่มว่าง, rollout ที่เปอร์เซ็นต์ยังไม่ครบ และ variation ที่ถูกใช้อยู่ถูกลบ

การลบและย้ายผ่าน `form/array-actions.ts` ซึ่งปิดการ validate รายตัวของ TanStack Form แล้วรัน schema ครั้งเดียว

### 4. ลดการ re-render

วัดด้วยเทสต์ (`components/__tests__/render-count.test.tsx`) ที่นับ component ที่ React รันจริงในแต่ละ commit ผ่าน hook ตัวเดียวกับที่ React DevTools ใช้ วัดใน jsdom จึงได้จำนวน render ไม่ใช่เวลา ฟอร์มที่ใช้วัดมี rule สองตัวและกลุ่มซ้อนสามชั้น

| การกระทำ                                    | ผลที่เทสต์ยืนยัน                                                                       |
| :------------------------------------------ | :------------------------------------------------------------------------------------- |
| พิมพ์ชื่อ flag                              | ช่องข้อความ re-render หนึ่งช่อง ไม่มี section, rule, กลุ่ม หรือแถวเงื่อนไขใด re-render |
| พิมพ์ค่าของเงื่อนไขที่อยู่ลึกสองชั้น        | เหมือนกัน                                                                              |
| พิมพ์ชื่อ flag ขณะที่ช่องอื่นผิดอยู่ 8 ช่อง | ช่องข้อความ re-render หนึ่งช่อง                                                        |
| เปลี่ยนชื่อ variation                       | select ของ Serve สามตัว ช่องเปอร์เซ็นต์ไม่ re-render                                   |
| เพิ่มเงื่อนไขในกลุ่มชั้นใน                  | กลุ่มนั้นกลุ่มเดียว                                                                    |

วิธีที่ใช้: component รากอ่านจาก store แค่ id ของ flag ที่เปิดอยู่, แต่ละ section เป็น `memo`, โหนดในต้นไม้รับแค่ `path`, กลุ่ม subscribe เฉพาะ "ลายเซ็น" ของลูก (id และชนิดตามลำดับ) เพราะ `mode="array"` ดูแค่ความยาวจึงไม่เห็นการสลับลำดับ และ preview ใช้ `form.Subscribe` ตามคำแนะนำในโจทย์ร่วมกับ `useDeferredValue`

### 5. Serve สามแบบ ตรวจเฉพาะแบบที่ใช้อยู่

ค่าของทั้งสามแบบเก็บคู่กันในฟอร์ม สลับไปมาแล้วค่าที่กรอกไว้ไม่หาย แต่ schema ตรวจและ output เขียนเฉพาะแบบที่เลือก ช่องตัวเลขจึงตรวจช่วงด้วยมือ ไม่อย่างนั้นช่องที่ว่างในแบบที่ไม่ได้ใช้จะเป็น error ที่มองไม่เห็น variation ที่เพิ่มหลังตั้ง percentage rollout จะถูกขอให้กรอกเปอร์เซ็นต์ ไม่ถูกนับเป็น 0 เอง

### 6. Query ที่เขียนออกมา

- operator ที่มีสัญลักษณ์ใช้สัญลักษณ์ตามตัวอย่าง `group == 'beta'` ที่เหลือใช้คำแบบ GoFeatureFlag (`co`, `sw`, `ew`, `in`, `pr`) ใส่วงเล็บเฉพาะที่ลำดับความสำคัญเปลี่ยน
- ชนิดของค่าอ่านจากสิ่งที่พิมพ์ (ตัวเลขและ `true`/`false` ไม่ใส่ quote ครอบด้วย quote เพื่อบังคับเป็นข้อความ) โดยทะเบียน operator กำหนดว่าแต่ละตัวรับอะไร ตาม grammar ของ GoFeatureFlag: `co`/`sw`/`ew` เป็น string เสมอ และ list ต้องเป็นชนิดเดียว
- ค่าที่ grammar อ่านไม่ได้หรืออ่านเป็นอย่างอื่นถูกปฏิเสธพร้อมวิธีแก้: `"`, `\` และการขึ้นบรรทัดใหม่ในค่า (เช่น `"beta" or key pr` จะกลายเป็นสองเงื่อนไข), จำนวนเต็มติดลบใน list, จำนวนเต็มที่ใหญ่เกิน และชื่อ attribute ที่ไม่ขึ้นต้นด้วยตัวอักษรหรือเป็นคำสงวน

### 7. เรื่องอื่น

- **Field ผูกกับ path:** โหนดและ rule ใช้ `key` ตามตำแหน่ง เพราะ field ที่เปลี่ยนชื่อจะ render หนึ่งครั้งด้วยค่าของตำแหน่งเก่า ซึ่งเคยทำให้หน้าจอล้ม ราคาคือแถวหลังแถวที่ถูกลบจะ mount ใหม่
- **Drag & drop:** `@dnd-kit` ทั้ง pointer และคีย์บอร์ด การตัดสินว่าโหนดไปลงที่ไหนเป็นฟังก์ชันล้วน (`resolveDropTarget`, `moveNode`)
- **อ้าง variation ด้วย id:** เปลี่ยนชื่อ variation แล้ว rule ที่ใช้มันไม่กระทบ
- **Monaco:** โหลดแบบ lazy เฉพาะฝั่ง browser ระหว่างรอและตอน server render แสดง JSON เดียวกันเป็นข้อความ ตัว editor โหลดจาก CDN ตามค่าเริ่มต้นของ library สำหรับ production ควร bundle เอง

## การทดสอบ

213 ข้อใน 12 ไฟล์ รันในเขตเวลาคงที่ที่ไม่ใช่ UTC เพื่อให้เทสต์ของวันที่จับการแปลงเขตเวลาที่ผิดได้บนทุกเครื่อง

- `model/__tests__/`: serializer, การย้ายโหนดทุกคู่ต้นทาง-ปลายทาง, output เทียบ `expected.json`, รูปแบบ GoFeatureFlag, schema ของไฟล์ และกรณีขอบของ validation
- `components/__tests__/`: ทดสอบผ่านหน้าจอด้วย Testing Library (mock เฉพาะ Monaco), ลากด้วยคีย์บอร์ดผ่าน sensor ของ dnd-kit, จำนวน render, ตำแหน่งของโฟกัสหลังเพิ่มและลบ และการถามยืนยันก่อนลบ
- `__tests__/architecture.test.ts`: ทิศทางการพึ่งพา
- ด้วยมือในเบราว์เซอร์: ลากด้วยเมาส์ในกลุ่มเดียวกัน ข้ามกลุ่ม และสลับ rule, ลากด้วยคีย์บอร์ด, progressive rollout, แท็บของ preview กับ Monaco ตัวจริง, โหมดมืด และจอกว้าง 375px

## สิ่งที่แก้นอก `your-codes`

- **`src/styles.css`:** template ประกาศสีของ shadcn เป็นตัวแปรบน `:root` ซึ่ง Tailwind v4 ไม่อ่าน class อย่าง `bg-card` และ `border-border` จึงไม่ถูกสร้าง ผมเพิ่มบล็อก `@theme inline` กับค่าสีมาตรฐานของ shadcn ต่อท้ายไฟล์ ผลข้างเคียงคือหน้าอื่นของ template แสดงสีตามที่ component ตั้งใจไว้
- **`src/components/ui/`:** เพิ่ม `label`, `textarea`, `native-select`, `switch`, `badge` ไม่ได้แก้ไฟล์เดิม
- **`package.json`, `pnpm-lock.yaml`:** เพิ่ม `@dnd-kit/*` และ `eslint` (template ใช้ `eslint` ผ่าน dependency ทางอ้อม `pnpm lint` จึงล้มบนเครื่องที่ติดตั้งใหม่)
- **`vitest.config.ts`, `vitest.setup.ts`:** config แยกสำหรับเทสต์ เพราะ plugin ของ TanStack Start ทำให้ Vitest โหลด React สองชุด
- **`src/lib/utils.ts`, `src/components/app-sidebar.tsx`, `README.md`:** แก้ import อย่างละบรรทัดให้ lint ผ่าน และเพิ่มบรรทัดที่ชี้มายังเอกสารนี้

## ข้อจำกัดที่ทราบ

- แท็บ `GO Feature Flag` ยังไม่ได้โหลดเข้า relay proxy จริง
- ไม่มี YAML/TOML และไม่มี operator `not` แยก (ใช้ปุ่ม NOT ของกลุ่ม)
- การลากด้วยเมาส์ไม่มีเทสต์อัตโนมัติระดับหน้าจอ และจอสัมผัสยังไม่ได้ทดสอบบนอุปกรณ์จริง
- การลบ flag, rule, กลุ่มที่มีมากกว่าหนึ่งรายการ และ Reset ถามยืนยันด้วย `window.confirm` ไม่มี undo
- Accessibility: โฟกัสย้ายตามหลังเพิ่มและลบ, การลากวางประกาศตำแหน่งแทน id ภายใน และวงโฟกัสของตัวควบคุมที่เขียนเองใช้สีตัวอักษรเพื่อให้ต่างจากพื้นอย่างน้อย 3:1 ที่ยังไม่ได้ทำ: ขอบช่องกรอกของ template ต่างจากพื้นไม่ถึง 3:1 (ไม่ได้แก้ component ของ template), เป้าสัมผัสของที่จับลากเล็กกว่า 44px และยังไม่ได้ลองกับ screen reader จริง
- ค่าของ variation ที่จำไว้ตอนสลับชนิดของ flag อยู่ได้ตราบที่ flag นั้นยังเปิดอยู่
- `pnpm audit` รายงานช่องโหว่ใน dependency ของ template ผมไม่ได้อัปเดต package ของ template
