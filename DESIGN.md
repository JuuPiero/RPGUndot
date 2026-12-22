# The Frostbound Crown — thiết kế

## Ý tưởng

Vương quốc **Aldmere**. Một năm trước, Regent **Malachar** đội lên đầu chiếc vương miện băng; từ đó tuyết rơi mãi trên
Ravenhold và mùa đông bò dần xuống núi, qua đồng hoang, qua rừng, về phía biển. Chỉ còn bốn **Ember Shrine** giữ nó
lại — và đêm qua ngọn lửa ở Saltmarsh đã tắt.

Rowan, squire cuối cùng của cảng Saltmarsh, mang ngọn nến được mồi từ ngọn lửa cũ đi thắp lại các đền, cùng
Cedric (tu sĩ đã thôi cầu nguyện từ khi nhà nguyện cháy), Isolde (học giả bỏ trốn khỏi triều đình, giữ một bí mật gia
đình) và Wren (nữ kiểm lâm mất làng vì Frost Wraith). Ở cuối đường là Malachar — người đội vương miện không phải vì
quyền lực mà để giữ lại một người đã mất.

Tham khảo: Octopath Traveler (HD-2D, khiên / Break, diorama tilt-shift), Chrono Trigger (ATB, Dual Tech, đội đi theo),
Final Fantasy IV–VI (cấu trúc hồi, boss nhiều phase), Super Mario RPG / Sea of Stars (timed hits), Dragon Quest
(làng, quán trọ, nhịp phiêu lưu), Trails / Persona (lịch NPC, thời gian trong ngày).

So với *Cloudvale* (game PiaEngine): thế giới khác hẳn (cảng biển → núi tuyết, phong cách anime trung cổ thay vì
mộc mạc), nhân vật khác, chiến đấu ATB thời gian thực có timed hits thay vì theo lượt, cây kỹ năng, chế tạo, Dual Tech,
lựa chọn có hậu quả và 2 kết thúc.

## Cốt truyện

| Hồi | Nhiệm vụ | Nội dung |
|---|---|---|
| I — The Last Ember | `main1` (6 bước) | Gặp Elder Aldous, tìm Cedric, trận hướng dẫn trên bến cảng, thắp đền Saltmarsh, bức thư nhắc tới một học giả |
| II — The Scholar of the Isle | `main2` (4 bước) | Qua bờ biển và Brackenmoor tới đảo Mirrormere; Isolde nhập đội; bị phục kích trên cầu đảo; thắp đền đảo; Grimtusk |
| III — Into the Frostspine | `main3` (3 bước) | Ravenwood, Wren nhập đội sau trận ở hollow, lodge của Brannoc, đèo tuyết, Snow Troll, thắp đền cuối |
| IV — The Frostbound Crown | `main4` (3 bước) | Cổng Ravenhold mất phong ấn, gargoyle, hiệp sĩ của Regent, phòng ngai; Malachar (3 phase → The Frostbound Wraith) |

- **Lựa chọn có hậu quả**: các lựa chọn trong hội thoại đặt flag (`rowan_blunt`, `isolde_trust`, …) đổi lời thoại về
  sau. Ở phòng ngai, nếu Isolde đã tin đội (`isolde_trust`), có thêm lựa chọn để cô nói chuyện với Malachar →
  kết thúc **The Hand Held Out**; nếu không (hoặc chọn kiếm) → **The Crown Shattered**. Màn kết thúc ghi thống kê
  (thời gian chơi, số trận, số lần Break, Perfect) và gợi ý kết thúc còn lại.
- **Mạch nhân vật**: Rowan và người cha theo Regent lên phía bắc; Cedric tìm lại lời cầu nguyện (Silent Bell, đền
  Saltmarsh); Isolde và bí mật về Malachar; Wren và đàn Frost Wraith.
- **7 nhiệm vụ phụ**, nhiều cái gắn với giờ / thời tiết: tìm con mèo chỉ ra ngoài ban đêm, hái Moonpetal chỉ nở ban
  đêm, săn sói quanh lodge (đếm số con), lấy lại thấu kính hải đăng từ đám cua (rương có quái canh), quặng cho lò rèn
  (mở đồ mới ở cửa hàng Bram), chuông nhà nguyện, xe hàng của Hilda.
- **Cutscene** là danh sách lệnh trong JSON (camera, diễn viên, emote, FX, nhạc, fade, letterbox, thời tiết / giờ) —
  không dùng Sequencer: hội thoại phân nhánh + trạng thái game nằm cùng chỗ, người viết sửa một file. Định dạng: README.

## Hình ảnh — HD-2D

- **Thế giới 3D** (`Tools/Generator/World.ts`, map `/Game/Frostbound/Maps/Aldmere`, khoảng 1 km × 0.5 km):
  - Landscape (heightmap sinh bằng code: bờ biển, đồng hoang, hồ, đèo núi; lớp cỏ / đất / đá / cát / tuyết; LOD xa).
  - Foliage: cây, bụi, cỏ, sậy, hoa, đá (cull theo khoảng cách).
  - Nhà khung gỗ mái đỏ, chợ, đài phun nước, nhà nguyện, hải đăng, bến tàu, lodge, lâu đài Ravenhold, cờ, đèn đường,
    đuốc — bộ model "anime trung cổ" sinh bằng code (`kit/anime`, `kit/medieval`, viền đen + toon shading).
  - SkyAtmosphere, SkyLight, ExponentialHeightFog volumetric, VolumetricCloud, 40 đèn ban đêm (NightLight tag).
  - Material dùng Material Parameter Collection `Night` / `Wet` / `SnowCover` / `Wind`: đất ướt khi mưa, tuyết phủ
    mặt hướng lên khi tuyết rơi (luôn có ở Frostspine), cây đung đưa theo gió.
- **Nhân vật pixel** (`Tools/Generator/kit/pixel`): chibi anime 80 px / ô, 14 hàng animation cho nhân vật chính (idle /
  walk / run 3 hướng, ready, attack, cast, hurt, guard, victory, down), dân làng / kẻ địch / quái riêng (quái to có ô
  lớn hơn), chân dung 5 cảm xúc cho mỗi nhân vật có tên.
  - Vẽ trên mặt phẳng đứng (`M_PixelSprite`: masked, lọc point, sáng theo mặt trời như thế giới, flash khi trúng đòn).
  - **Bóng**: sprite đổ bóng đúng hình theo mặt trời (masked material đổ bóng) + blob mềm dưới chân mờ dần theo độ cao.
- **Camera**: góc diorama (pitch −32°, FOV 34°, cách 25 m), đi theo mượt (critically damped) và nhìn trước hướng
  đi; tilt-shift (depth of field nông); shot cutscene / trận có easing; rung màn hình.
- **Hậu kỳ**: bloom, vignette, grading theo giờ / thời tiết (exposure, white balance, saturation, contrast, tint xanh ban
  đêm) đặt trên PostProcessSettings của camera.
- **FX**: 21 hiệu ứng pixel (chém, phép, hồi máu, nổ…) + hệ Niagara (trúng đòn theo nguyên tố, Break, level up, hào
  quang, khói bụi; thời tiết: mưa có vệt và bắn nước, tuyết, bão tuyết, lá, sương, bụi nắng, đom đóm, tàn lửa, lửa
  đền). Hit-stop, knockback, số sát thương bật lên, "WEAK", "BREAK", vòng timing.
- **UI**: khung tối viền vàng + giấy da (phong cách sách cổ), font serif small-caps, danh sách / hộp thoại có easing,
  chân dung đổi cảm xúc, banner tên vùng, letterbox trong cutscene, HUD đồng hồ / la bàn / nhiệm vụ.

## Cơ chế

- **Khám phá**: đi / chạy với va chạm thật (Character + CharacterMovement), 3 đồng đội đi theo dấu chân và đứng thành
  đội hình khi dừng. Nói chuyện, rương, điểm hái (mọc lại sau 24 giờ), đền, trigger cốt truyện. NPC đi theo lịch giờ,
  có câu nói vu vơ (bong bóng chữ). Quái **symbol** đi lang thang / đuổi theo trong tầm nhìn; ban đêm có nhóm khác.
- **Chiến đấu** (`Game/Battle.ts`, không phụ thuộc engine, được test mô phỏng):
  - ATB: gauge đầy theo Spd. Wait mode dừng gauge khi mở menu lệnh; L / R đổi nhân vật đang sẵn sàng.
  - Lệnh: Attack, Skills, Dual Tech, Items, Guard, Flee.
  - Timed hits: mỗi đòn của đội được chấm Perfect ×1.35 / Good ×1.1 theo lúc bấm. Mỗi đòn của quái có thể đỡ:
    Perfect giảm 50%, Good giảm 20%. Perfect làm đầy gauge **Momentum** chung.
  - 6 nguyên tố. Điểm yếu lộ ra khi trúng hoặc khi dùng Study. Trúng điểm yếu ×1.5 và trừ khiên; hết khiên = **Break**:
    quái mất lượt kế tiếp và nhận ×1.5.
  - Dual Tech: 2 nhân vật đánh cùng lúc, trả bằng gauge Momentum đầy.
  - Trạng thái: burn, chill, shock, poison, mark, sleep, blind, weak, cùng các buff.
  - Quái báo trước đòn mạnh (charge) → nên Guard hoặc Break nó trước.
  - Boss nhiều phase: đổi bảng chiêu, có thoại, biến hình (đánh quá tay cũng không bỏ qua được phase biến hình).
  - Passive: Riposte, Last Stand, Mana Font… Ăn cắp, Scan.
  - **Cân bằng trận cốt truyện** (`Tools/Tests/GameTests.ts` ▸ `ROUTE`): cấp của đội ở mỗi trận được *tính*, không
    đoán — XP của các trận / nhiệm vụ chính trước đó + 4 trận thường của vùng (không cày, không nhiệm vụ phụ). Ở cấp đó
    canh nhịp tốt phải thắng ≥ 90 %, không canh nhịp vẫn thắng ≥ 50 % (trừ trùm cuối). Trước 2026-12 cấp được viết tay,
    cao hơn thực tế ~2 cấp: Grimtusk (trận thứ 2) gặp ở cấp 3 mà không thắng nổi; nay còn 1 lợn rừng hộ tống và
    `Scale` 0.75. Các trận cuối (Snow Troll, cổng / sân Ravenhold, Malachar) cũng giảm `Scale` theo đúng cấp đó.
- **Phát triển**: XP chia đều (người gục nhận một nửa), cấp → SP → **cây kỹ năng** (skill / passive / chỉ số, có
  nhánh), trang bị 3 ô (so sánh chỉ số khi mua / mặc), chế tạo ở lò rèn và bàn giả kim, 4 cửa hàng (giờ mở cửa, hàng
  mới mở khóa theo cốt truyện / nhiệm vụ).
- **Ngày đêm** (`Game/Sky.ts`, `World/Atmosphere.ts`): đồng hồ chạy khi người chơi tự do, mặt trời / mặt trăng xoay
  theo giờ, key ánh sáng (màu, cường độ, sương, exposure) nội suy mượt. Đèn bật lúc chạng vạng (và ngày âm u), lửa bập
  bùng. Gameplay: NPC / cửa hàng theo giờ, quái đêm, nhiệm vụ đêm, cảnh báo lần đầu trời tối / bão tuyết, nghỉ trọ tới
  07:00 hoặc chờ ở đền với time-lapse thấy được.
- **Thời tiết** (`Game/Sky.ts` + `Data/Weather.json`): mỗi vùng có trọng số thời tiết riêng (bờ biển hay mưa / bão,
  đèo phía bắc tuyết / bão tuyết); đổi sau vài giờ trong game (bốc thăm tất định theo vùng + giờ), pha trộn 18 s (mây, sương, ánh nắng, ướt, tuyết, gió, hạt, âm thanh). Cốt truyện có thể ép thời
  tiết trong cảnh. Đồng hồ + thời tiết được lưu.
- **Lưu**: localStorage, 3 ô + Auto, Continue = ô mới nhất; save cũ thiếu field mới vẫn tải được (giá trị mặc định).

## Kiến trúc

| Thư mục | Vai trò |
|---|---|
| `Source/RpgUndot/Game/` | Luật game không phụ thuộc engine: State (save), Stats (cấp, cây kỹ năng, trang bị), Battle, Story (runner), Sky (đồng hồ + thời tiết), Data (JSON), Audio (WebAudio tổng hợp), Input |
| `Source/RpgUndot/World/` | Phần dùng engine: Game (vòng lặp, host của cốt truyện), Field, BattleStage, CameraRig, Atmosphere, PixelSprite, Fx, Ground |
| `Source/RpgUndot/Ui/` | UI DOM: Ui (hộp thoại, danh sách, banner, fade…), Hud, Menus, Style |
| `Source/RpgUndot/Data/` | Dữ liệu (README ▸ Dữ liệu) |
| `Tools/Generator/` | Sinh map, model, material, sprite, chân dung, Niagara |
| `Tools/Tests/` | Test không cần engine (`node Tools/test.mjs`) |

`FrostPlayerController` tạo `Game` khi BeginPlay và gọi `Game.tick(dt)` mỗi khung; `HeroCharacter` là pawn có va chạm
(sprite của nó do Field vẽ). Cả game chạy trong một level.

## Hiệu năng

Đo bản build web, 1280 × 720, Chrome + GTX 1650 (headless, GPU thật), ở thị trấn với cả đội:

| Cảnh | Trung vị khung | p95 | Logic game / khung |
|---|---|---|---|
| Saltmarsh, sáng, trời quang | 27.8 ms | 62.6 ms | 0.5 ms |
| Saltmarsh, mưa (sương + hạt) | 20.8 ms | 21.0 ms | 0.3 ms |

Phần lớn thời gian là render của engine (landscape + foliage + sương / mây volumetric); logic game < 1 ms. Không dùng
World Partition: map ~1 km, một level vẫn đủ nhanh.

## Còn thiếu / có thể làm tiếp

- Âm nhạc / tiếng động là tổng hợp bằng WebAudio (giai điệu ngắn lặp lại), chưa phải bản nhạc soạn đầy đủ.
- Tán cây và cỏ không phủ tuyết theo thời tiết (chỉ mặt đất / đá / mái nhà); cỏ xanh vẫn mọc ở Frostspine.
- Chưa đổi phím trong game (bàn phím / tay cầm cố định như README).
- Cutscene dùng script JSON, không có Level Sequence nào.
