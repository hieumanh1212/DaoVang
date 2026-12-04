# ⛏️ Đào Vàng – Bubu & Dudu

Game đào vàng 2 người chơi online trên trình duyệt. Bubu đứng bên trái, Dudu đứng bên phải. Mỗi người một móc câu tự đung đưa, cùng đào chung một bãi.

- **Frontend:** React + Vite + TypeScript, vẽ bằng Canvas, host miễn phí trên **GitHub Pages**
- **Server realtime:** Cloudflare Workers + Durable Objects (WebSocket), dùng **gói Free**
- **Chi phí: 0đ**

## Luật chơi

- Móc tự đung đưa. Bấm **Space / ↓** hoặc **chạm vào bãi đào** để thả móc.
- Vàng to và đá to kéo **rất chậm**. Kim cương nhỏ nhưng đắt. Túi **?** có thể ra tiền, thuốc nổ hoặc sức mạnh.
- Móc trúng **thùng TNT** thì nổ, phá hết các món xung quanh.
- 🧨 Đang kéo món nặng thì bấm **↑** hoặc nút 🧨 để cho nổ, móc về ngay.
- Món đã bị móc của người kia nhắm trúng thì móc mình đi xuyên qua (ai thả trước người đó được).
- 🐹 **Chuột chũi** chạy qua lại (con ngậm 💎 đáng 602$), từ màn 3 có **túi bí ẩn trôi** chầm chậm: phải canh lúc nó chạy tới.
- Màn 1 dài 60 giây, mỗi màn sau bớt 1 giây (ít nhất 45 giây). Càng về sau càng nhiều đá, nhiều TNT, vàng nằm càng sâu.
- Mỗi 5 màn có 1 **màn đặc biệt**: 💰 Kho báu (toàn kim cương, 20 giây) · 🌪️ Gió lớn (móc đưa nhanh, không đều) · 🪨 Động đất (giữa màn mọi thứ đổi chỗ) · 🌙 Đêm tối (chỉ khi bật chế độ nói chuyện).
- Hết màn có **cửa hàng**: 🧨 thuốc nổ, 💪 nước tăng lực, 🍀 cỏ bốn lá, 📕 sách đá, 💎 nước đánh bóng, 😈 túi tham lam (tiền của bạn ×2 nhưng móc kéo chậm một nửa).
- 🏆 **Kỷ lục** lưu trên máy theo từng bạn chơi cùng, hiện ở phòng chờ; phá kỷ lục thì có thông báo lúc hết ván.
- Có thể "nói" bằng emoji: bong bóng hiện trên đầu nhân vật.

| Chế độ | Luật |
|---|---|
| 🤝 **Hợp sức** | Chung một túi tiền. Mỗi màn phải đào thêm một phần giá trị bãi đào (màn 1 ~42%, mỗi màn +2%, tối đa 75%) mới qua màn. Chơi tới khi trượt. Hai người móc trúng món giá trị cách nhau ≤ 2 giây → **COMBO ×1.5**. Mỗi màn có 1 **nhiệm vụ phụ** (lấy N kim cương / N vàng to / không móc trúng đá), xong thì thưởng thêm ~25% mục tiêu. |
| ⚔️ **Đối đầu** | Mỗi người một túi. Sau **5 màn** ai nhiều tiền hơn thắng. |

### 🎙️ Chế độ "Hai bạn nói chuyện được với nhau"

Chủ phòng bật ở phòng chờ khi hai người đang gọi điện / ngồi cạnh nhau (mặc định **tắt**). Khi bật có thêm:

- **Vàng siêu to 🤝 (2000$, Hợp sức, từ màn 3):** móc đầu tiên chạm vào sẽ giữ chờ 1,5 giây; móc thứ hai chạm kịp thì hai người cùng kéo lên và chia đôi tiền, không kịp thì tuột. Không nổ được bằng 🧨 hay TNT.
- **Màn 🌙 Đêm tối** trong vòng xoay màn đặc biệt: chỉ thấy quanh đầu móc của cả hai người.

## Chơi trên điện thoại

- Bấm nút **🔄 Xoay ngang** (thanh trên cùng):
  - **Android (Chrome):** game bật toàn màn hình và khoá màn hình nằm ngang.
  - **iPhone (Safari không cho khoá hướng):** game tự xoay giao diện 90°, bạn chỉ cần cầm ngang điện thoại.
- Khi màn hình nằm ngang, bãi đào chiếm hết chiều cao. Nút 🧨, emoji, tắt tiếng và rời phòng nằm ở cột bên phải.
- Chạm vào chỗ nào trên bãi đào cũng thả móc. Khi đang chơi, trang không cuộn và màn hình không tự tắt.
- iPhone: bấm Chia sẻ → **Thêm vào MH chính** rồi mở game từ biểu tượng đó để chơi toàn màn hình, không có thanh địa chỉ.

## Ảnh Bubu / Dudu

Bỏ ảnh vào 2 thư mục (tên file tuỳ ý, png / jpg / webp / gif / avif):

```
dao-vang/bubu/   ← ảnh Bubu
dao-vang/dudu/   ← ảnh Dudu
```

- **PNG nền trong suốt** là đẹp nhất. Ảnh **JPG nền trắng hoặc nền một màu** cũng được, game tự xoá nền.
- Chủ phòng mặc định là **Dudu**, người vào sau là **Bubu**. Trong phòng chờ, mỗi người **tự chọn nhân vật và ảnh** của mình.
  Nhân vật người kia đang giữ thì bị khoá (chủ phòng chọn Dudu thì người sau chỉ chọn được các ảnh Bubu). Chủ phòng bấm **⇄** để đổi nhân vật cho nhau.
- Ảnh được đánh số theo tên file. Thêm ảnh mới thì đặt tên sao cho xếp **sau** các ảnh cũ để không làm lệch lựa chọn.
- Thư mục còn trống thì game vẽ gấu bằng code (Bubu trắng, Dudu nâu).
- Chạy local: thêm / xoá ảnh xong thì **tắt và chạy lại** `start.bat` để Vite nhận ảnh mới.

## Chạy trên máy

Cần **Node.js 20+**. Bấm đúp `start.bat`, hoặc:

```bash
npm install
npm run dev
```

Mở http://localhost:5177 (server socket chạy ở cổng 8790). Muốn thử 2 người trên một máy thì mở 2 tab.

```bash
npm test                 # unit test
npm run typecheck        # kiểm tra kiểu TypeScript
```

## Cấu trúc

```
dao-vang/
├── bubu/, dudu/          ảnh nhân vật của bạn
├── client/src/
│   ├── components/       Home, Lobby, Hud, Field (canvas), Overlays (màn / cửa hàng), GameOver
│   └── lib/              draw.ts (vẽ bãi đào), shapes.ts (vàng, đá, gấu), sprites.ts (ảnh + xoá nền),
│                         useGame.ts (state + kết nối), sfx.ts (âm thanh)
├── server/src/
│   ├── index.ts          Worker + Durable Object "Room"
│   ├── game.ts           luồng phòng chơi: màn, cửa hàng, điểm
│   ├── mining.ts         móc câu: thả, móc trúng, kéo, nổ
│   └── field.ts          sinh bãi đào, mục tiêu, giá đồ, túi bí ẩn
├── shared/
│   ├── protocol.ts       giao thức + thông số game
│   ├── physics.ts        hình học móc câu (server và client dùng chung)
│   └── items.ts          thông số các món và đồ trong cửa hàng
└── tests/
```

Server không gửi vị trí móc liên tục. Lúc thả móc, server tính trước bằng hình học (tia từ ròng rọc tới món đầu tiên) và gửi các mốc thời gian, mỗi máy tự nội suy nên 2 người thấy móc ở cùng chỗ mà rất ít tốn mạng.

## Đưa lên mạng (miễn phí)

- Repo: https://github.com/hieumanh1212/DaoVang
- Game: https://hieumanh1212.github.io/DaoVang/
- Server socket: `wss://dao-vang-server.hieugartic.workers.dev` (đã ghi sẵn trong `client/src/lib/config.ts`, không cần biến `VITE_SERVER_URL`)

1. **Server:** `cd server && npx wrangler deploy` (chạy lại mỗi khi sửa `server/` hoặc `shared/`).
2. **GitHub Pages:** Settings → Pages → Source = **GitHub Actions**. Mỗi lần push lên `main`, workflow *"Deploy client lên GitHub Pages"* tự build và deploy.

## Tùy biến nhanh

| Muốn đổi | Sửa ở đâu |
|---|---|
| Thời gian mỗi màn, số màn Đối đầu, thời gian cửa hàng | `GAME` trong `shared/protocol.ts` |
| Giá trị, kích thước, độ nặng của vàng / đá / kim cương | `ITEMS` trong `shared/items.ts` |
| Đồ trong cửa hàng, giá | `SHOP` trong `shared/items.ts` |
| Số lượng món mỗi màn, mục tiêu Hợp sức, túi bí ẩn | `server/src/field.ts` |
| Tốc độ đung đưa / thả / kéo móc | `CLAW` trong `shared/physics.ts` |
| Màu nền đất, cách vẽ nhân vật | `client/src/lib/draw.ts`, `client/src/lib/shapes.ts` |
