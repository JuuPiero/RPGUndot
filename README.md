# The Frostbound Crown — A Tale of Aldmere

Game RPG 2.5D kiểu "HD-2D" làm trên **Undot**: thế giới 3D (Landscape, foliage, sương volumetric, mây volumetric,
mặt trời / mặt trăng theo giờ, thời tiết theo vùng), nhà cửa / lâu đài / thuyền theo phong cách anime trung cổ, nhân
vật và quái vật **pixel-art** trên mặt phẳng đứng có bóng đổ theo mặt trời, chiến đấu **ATB + timed hits**, cốt
truyện 4 hồi với lựa chọn và 2 kết thúc. Mọi chữ trong game là **tiếng Anh**; cốt truyện / nhiệm vụ là dữ liệu JSON
tách khỏi code.

Mọi tài nguyên (model, texture, sprite, chân dung, Niagara, nhạc / tiếng động) đều được sinh bằng code — không dùng
asset bên ngoài.

## Mở trong editor

```sh
# từ thư mục Undot (E:\Workspace\ts\Undot)
node scripts/undot.mjs editor E:/Workspace/ts/RpgUndot
```

Map mặc định là `/Game/Frostbound/Maps/Aldmere`. Bấm **Play** (PIE): game bắt đầu ở màn hình tiêu đề
(Continue / New Journey / Load / Settings).

## Build

```sh
node scripts/undot.mjs build E:/Workspace/ts/RpgUndot --target web   # → RpgUndot/Saved/StagedBuilds/Web
```

Mở `Saved/StagedBuilds/Web/index.html` qua một web server tĩnh (vd. `npx serve`). Lần tải đầu tiên mất 30–45 s
(biên dịch shader, xem ENGINE_NOTES.md §2).

## Điều khiển

| Phím | Tay cầm | Tác dụng |
|---|---|---|
| WASD / mũi tên | D-Pad | Di chuyển, chọn trong menu |
| Shift | X | Chạy |
| Enter / Space / Z / E | A | Nói chuyện, mở rương, hái, xác nhận, lướt hội thoại; ngoài bản đồ: **chém** (chém trúng quái trước = First Strike) |
| Esc / X / Q / Backspace | B | Quay lại |
| Tab / C / M | Start / Y | Menu |
| L | — | Journal (nhiệm vụ) |
| J | Back | Bản đồ Aldmere |
| PgUp / PgDn (1 / 3) | LB / RB | Đổi nhân vật / tab trong menu, đổi nhân vật sẵn sàng trong trận |
| F3 | — | Dòng debug (thời gian xử lý game mỗi khung, giờ, thời tiết, vùng) |

Trong trận: chọn lệnh khi gauge ATB của nhân vật đầy. Khi đòn đánh trúng, bấm **Enter đúng lúc vòng thu nhỏ chạm
vòng trong** (Perfect ×1.35, Good ×1.1); khi quái đánh, bấm đúng lúc để **đỡ** (Perfect giảm 50%, Good 20%).
Settings có Wait mode (gauge dừng khi đang mở menu), Assist (bấm hụt vẫn tính Good), độ rộng cửa sổ timing, tốc độ
trận, tốc độ chữ, âm lượng nhạc / hiệu ứng / môi trường.

## Nội dung

- **4 nhân vật**: Rowan (Squire of Saltmarsh, kiếm), Isolde (Scholar of the Isle, phép), Cedric (Brother of the Dawn,
  hồi máu / Holy), Wren (Ranger of Ravenwood, cung).
- **7 vùng**: Saltmarsh Harbour (thị trấn cảng), The Saltmarsh Coast (hải đăng, bến tàu), Mirrormere Vale (hồ, đảo
  học giả), Brackenmoor (đồng hoang, vòng đá), Ravenwood (rừng sồi, lodge), The Frostspine Pass (núi tuyết, hồ băng),
  Ravenhold Keep (lâu đài của Regent).
- **Cốt truyện chính** 4 hồi (The Last Ember → The Scholar of the Isle → Into the Frostspine → The Frostbound Crown):
  thắp lại 4 Ember Shrine, hạ Regent Malachar (3 phase, biến hình thành The Frostbound Wraith), **2 kết thúc** tùy
  lựa chọn và độ tin cậy với Isolde.
- **7 nhiệm vụ phụ**: The Dark Lamp, Where Is Sooty? (chỉ ban đêm), The Silent Bell, Steel for Saltmarsh,
  The Witch's Errand (hoa chỉ nở ban đêm), The Lodge Hunt (đếm sói), Hilda's Spilled Cart.
- **Chiến đấu ATB**: gauge theo tốc độ, timed hits / timed blocks, 6 nguyên tố (Physical, Fire, Ice, Storm, Holy,
  Shadow), khiên + điểm yếu → **Break**, gauge Momentum chung → **6 Dual Tech** (Flame Blade, Aegis of Dawn,
  Thunder Volley, Blessed Arrow, Twin Fang, Starfall), 8 trạng thái (burn, chill, shock, poison, mark, sleep, blind,
  weak), quái báo trước đòn mạnh (charge), boss nhiều phase (đổi bảng chiêu, thoại, biến hình), Study / Scan, ăn cắp,
  phản đòn, Last Stand. Quái là **symbol** đi lang thang trên bản đồ (đuổi theo khi thấy); chém trúng trước = First
  Strike, bị đụng từ sau lưng = Ambushed. Thua trận ngoài bản đồ = về đền gần nhất mất 25% vàng; thua trận cốt
  truyện = Retry / Load / Title.
- **Phát triển**: XP / cấp, **cây kỹ năng** mỗi nhân vật (skill, passive, chỉ số; điểm SP theo cấp), trang bị (vũ khí /
  giáp / bùa), 59 vật phẩm, **chế tạo** ở lò rèn và bàn giả kim (18 công thức), hái nguyên liệu (mọc lại sau
  24 giờ trong game), 4 cửa hàng có giờ mở cửa, rương (một số có quái canh), Bestiary.
- **Ngày đêm**: 1 giờ trong game = 50 s. Mặt trời / mặt trăng, màu trời, sương, mây, exposure và grading theo giờ;
  đèn đường, đuốc, cửa sổ sáng lúc chạng vạng; NPC đi theo lịch (giờ làm, giờ ngủ), cửa hàng đóng cửa ban đêm; quái
  ban đêm mạnh hơn và khác loại; nhiệm vụ chỉ làm được ban đêm; nghỉ ở quán trọ / đền (tua nhanh thời gian thấy
  được trên màn hình); đồng hồ + mặt số trên HUD.
- **Thời tiết** theo vùng, chuyển mượt: Clear, Cloudy, Rain, Storm (sấm chớp), Fog, Snow, Blizzard, Leafwind — hạt
  Niagara quanh camera (mưa có vệt + bắn nước, tuyết, bão tuyết, lá, sương, bụi nắng, đom đóm ban đêm), mặt đất ướt /
  phủ tuyết (Material Parameter Collection), âm thanh môi trường chuyển dần (mưa, gió, biển, chim, côn trùng đêm).
- **Lưu / tải**: 3 ô (Menu ▸ Save hoặc ở đền) + ô Auto (cốt truyện tự lưu ở các mốc bằng lệnh `save`), Continue.
  Lưu cả giờ, thời tiết, vị trí.
- **Bản đồ** (phím J / Menu ▸ Map): vùng, hồ, đường, đền đã thắp / chưa thắp, vị trí đội, mục tiêu nhiệm vụ.
  HUD có la bàn với dấu ◆ chỉ mục tiêu và khoảng cách.
- **Đền Ember** (sau khi thắp): nghỉ hồi máu, lưu, **dịch chuyển nhanh** giữa các đền, chờ tới giờ (sáng / trưa /
  chiều / đêm).

## Dữ liệu (sửa không cần đụng code)

| File (`Source/RpgUndot/Data/`) | Nội dung |
|---|---|
| `Story/Act1..4.json`, `Side.json`, `Common.json` | Toàn bộ hội thoại, lựa chọn, cutscene (định dạng bên dưới) |
| `Quests.json` | Nhiệm vụ: các bước, mô tả, `Target` (để la bàn / bản đồ chỉ đường), phần thưởng |
| `Npcs.json` | NPC: tên, sprite, chân dung, lịch theo giờ (`Schedule`), điều kiện hiện, lời thoại (`Talk`), câu nói vu vơ (`Bark`) |
| `Heroes.json` | Nhân vật: chỉ số theo cấp, cây kỹ năng, trang bị ban đầu |
| `Skills.json`, `Items.json`, `Recipes.json`, `Shops.json` | Kỹ năng (cả Dual Tech), vật phẩm, công thức chế tạo, cửa hàng (giờ mở, hàng theo điều kiện) |
| `Enemies.json`, `Encounters.json` | Quái (chỉ số, điểm yếu, khiên, bảng chiêu, phase boss), nhóm quái theo vùng / ban đêm, trận cốt truyện |
| `Field.json` | Rương, điểm hái, đền, trigger cốt truyện, điểm bắt đầu |
| `Clock.json`, `Weather.json` | Key ánh sáng theo giờ; các kiểu thời tiết (`Looks`) và thời tiết của từng vùng |
| `Data/World.json` (thư mục gốc) | Sinh bởi `Tools/Generator/World.ts`: địa điểm (mét), vùng, đường, đèn — không sửa tay |

### Định dạng cốt truyện

Mỗi file có `"Scenes": { "<id>": [lệnh, …] }`. Một lệnh là một object, **key đầu tiên là động từ**:

```jsonc
{ "say": "elder", "mood": "sad", "text": "Rowan. Thank the dawn." }      // thoại: hero / NPC id / "narrator"; mood = chân dung
{ "choice": [ { "text": "\"I'll bring him.\"", "do": [ … ] },
              { "text": "Talk to him.", "if": "flag:isolde_trust", "do": [ … ] } ] }
{ "if": "quest:main1>=light_town && night", "then": [ … ], "else": [ … ] }
{ "set": "rowan_blunt" }  { "set": "ending", "to": "shatter" }  { "add": "wolves_hunted", "by": 1 }
{ "give": "shrine_key", "count": 1 }  { "take": "ore", "count": 3 }  { "gold": 120 }  { "xp": 200 }
{ "quest": "main1", "step": "find_cedric" }  { "quest": "s_cat", "done": true }
{ "join": "cedric", "level": 3 }  { "leave": "wren" }  { "heal": true }
{ "goto": "scene" }  { "call": "scene" }  { "end": true }
{ "battle": "grimtusk", "lose": [ … ], "flee": [ … ], "win": [ … ] }  // nhóm trong Encounters.json ▸ Bosses
```

Lệnh dàn dựng (game thực hiện): `cam` (`"place:x"`, `"npc:x"`, `"player"`, `"follow"`; `dist`, `pitch`, `yaw`, `time`),
`move` / `face` / `actor` / `remove` / `anim` / `emote` (nhân vật trong cảnh), `fx`, `sfx`, `music`, `fade`, `wait`,
`flash`, `shake`, `banner`, `title`, `credits`, `ending`, `shop`, `craft`, `rest`, `teleport`, `time` (tua tới giờ),
`weather` (ép thời tiết trong cảnh), `shrine`, `save`, `follow`, `party`.

Điều kiện (`if`, `If` của NPC / rương / trigger / hàng trong shop): `flag:x`, `flag:x=v`, `flag:x>=3`, `quest:id`,
`quest:id=step`, `quest:id>=step`, `quest:id.done`, `item:x`, `item:x>=2`, `gold>=100`, `party:wren`, `hour>=18`,
`day>=3`, `weather:rain`, `night` / `day` / `dawn` / `dusk`, ghép bằng `&&`, `||`, `!`.

`node Tools/test.mjs` kiểm tra mọi tham chiếu (scene, item, quest, step, NPC, hero, nhóm quái, động từ, điều kiện),
chạy mọi scene với host giả, mô phỏng trận và **báo lỗi nếu có chữ tiếng Việt**.

## Sinh nội dung

```sh
node Tools/run.mjs World      # map Aldmere: landscape, foliage, nhà, lâu đài, đèn, Data/World.json (~2 phút)
node Tools/run.mjs Sprites    # sprite sheet nhân vật / quái, chân dung, Niagara + material FX (~1 phút)
```

Cần thư mục Undot cạnh dự án (hoặc biến `UNDOT_ENGINE`). Kết quả là xác định (chạy lại cho ra cùng file).

## Kiểm tra

```sh
node Tools/test.mjs                      # luật game, cốt truyện, trận, thời tiết, save — không cần engine (~2 s)
npx tsc -p tsconfig.json --noEmit        # typecheck
```

Đọc thêm: [DESIGN.md](DESIGN.md) (thiết kế), [ENGINE_NOTES.md](ENGINE_NOTES.md) (vấn đề engine gặp phải).
