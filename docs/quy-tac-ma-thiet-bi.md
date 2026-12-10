# Quy tắc đặt mã thiết bị – Media Mice

Bảng đổi mã cho toàn bộ thiết bị cũ: [doi-ma-thiet-bi.csv](doi-ma-thiet-bi.csv) (mở bằng Excel).

## 1. Cấu trúc mã

```
MM - LOẠI - HÃNG - MODEL - SỐ
```

| Phần | Quy định | Ví dụ |
|---|---|---|
| `MM` | Cố định, viết tắt Media Mice | `MM` |
| `LOẠI` | Mã danh mục, lấy theo bảng ở mục 2 | `CAM` |
| `HÃNG` | Mã hãng, lấy theo bảng ở mục 3 | `LUMIX` |
| `MODEL` | Tên model viết liền, chỉ gồm chữ IN HOA và số | `S5IIX` |
| `SỐ` | 2 chữ số, đánh riêng cho từng model, bắt đầu từ `01` | `01` |

Ví dụ: `MM-CAM-LUMIX-S5IIX-01`, `MM-WMIC-RODE-PRO-07`, `MM-LENS-LUMIX-S24105-01`.

**Quy định chung**
- Chỉ dùng chữ in hoa A–Z, số 0–9 và dấu gạch ngang `-` để ngăn cách các phần.
- Không dùng dấu, khoảng trắng, `/` hay `.`, và không dùng `-` bên trong phần MODEL.
  - `24/105` viết thành `24105`.
  - `5.5"` viết thành `DC550` (dùng tên model).
- **Số đánh theo model**, không theo danh mục. Ví dụ có 8 pin Lumix và 2 pin Sony thì đánh `BLK22-01`…`-08` và `NPFV100-01`, `-02`.
- Số đã dùng thì **không dùng lại**, kể cả khi máy hỏng hay thanh lý. Máy mới lấy số lớn nhất đang có cộng 1.
- Mua thêm model mới thì mã mới bắt đầu từ `-01`.
- Không biết model thì tạm ghi `STD`. Khi biết model thật thì đổi một lần và dán lại nhãn.
- Máy không rõ hãng hoặc hàng no-name thì ghi hãng là `OEM`.

## 2. Mã danh mục (LOẠI)

| Danh mục trong app | Mã |
|---|---|
| Camera | `CAM` |
| Lens | `LENS` |
| Battery | `BATT` |
| Dock Charge | `CHARGE` |
| Mic Wireless | `WMIC` |
| Mic | `MIC` |
| Sound Recorder | `REC` |
| Lighting | `LIGHT` |
| Monitor | `MON` |
| Wireless Video | `WVID` |
| Gimbal | `GIMBAL` |
| Tripod (gồm cả monopod) | `TRIPOD` |
| Slider | `SLIDER` |
| Filter | `FILTER` |
| CamLink | `LINK` |
| Cable (dây cáp) | `CABLE` |
| Light Stand (chân đèn, kể cả C-stand) | `STAND` |
| Softbox (softbox, dome, lantern, tản sáng gắn đèn) | `SOFT` |

Khi thêm danh mục mới, đặt một mã ngắn từ 3 đến 6 chữ và bổ sung vào bảng này.

## 3. Mã hãng (HÃNG)

| Hãng | Mã | | Hãng | Mã |
|---|---|---|---|---|
| Panasonic Lumix | `LUMIX` | | Accsoon | `ACCSOON` |
| Sony | `SONY` | | Viltrox | `VILTROX` |
| Blackmagic Design | `BMD` | | Feelworld | `FEELWORLD` |
| RODE | `RODE` | | Neewer | `NEEWER` |
| Sennheiser | `SENN` | | Haida | `HAIDA` |
| Shure | `SHURE` | | ZGCine | `ZGCINE` |
| Senal | `SENAL` | | Benro | `BENRO` |
| Zoom | `ZOOM` | | Libec | `LIBEC` |
| Godox | `GODOX` | | MBFoto | `MBFOTO` |
| Zhiyun | `ZHIYUN` | | YC Onion | `YCONION` |
| Ulanzi | `ULANZI` | | Elgato | `ELGATO` |
| SmallRig | `SMALLRIG` | | Không rõ hãng | `OEM` |
| DJI | `DJI` | | Canon | `CANON` |
| Nikon | `NIKON` | | Panasonic (không phải dòng Lumix) | `PANASONIC` |
| Sanyo | `SANYO` | | KingMa | `KINGMA` |
| RAVPower | `RAVPOWER` | | Powerowl | `POWEROWL` |
| Pisen | `PISEN` | | | |

Hãng lấy theo **chữ in trên máy**. Ví dụ ống kính in "LUMIX" thì ghi `LUMIX`, còn sạc pin tiểu in "Panasonic" thì ghi `PANASONIC`.

**Dock sạc:** phần MODEL ghi **loại pin mà sạc dùng**, vì đó là thông tin cần biết khi mượn:
- `AAAX4` / `AAAX8`: sạc pin tiểu AA/AAA 4 khe / 8 khe (chữ X in hoa, nghĩa là "x 4 khe")
- `BLK22`: sạc đơn, `BLK22X2`: sạc đôi
- `NPF`: pin NP-F550/750/970, `NPFV`: pin Sony NP-FV/FH/FP
- Sạc có tên model riêng thì dùng tên đó, ví dụ `BQCC55`, `MH25A`.

**Dây cáp:** phần MODEL ghi **đầu A + `TO` + đầu B**. Trong form chỉ cần gõ "USB-C to USB-C", app tự chuyển thành `USBCTOUSBC`.
- `MM-CABLE-SMALLRIG-HDMITOMICROHDMI-01`: cáp HDMI ra Micro HDMI
- `MM-CABLE-OEM-USBCTOUSBC-01`: cáp USB-C hai đầu, không rõ hãng
- `MM-CABLE-OEM-XLRTO35-01`: cáp XLR ra jack 3.5
- Độ dài (VD: 1m, 30cm) ghi ở **Tên gọi**, không đưa vào mã.
- Cáp nhỏ, rẻ, dùng chung (như USB-C sạc) có thể gom thành 1 bộ và dán 1 nhãn lên túi đựng.

## 4. Thiết bị con (bộ nhiều món)

Lấy mã máy mẹ rồi thêm vai trò của món con:

| Vai trò | Hậu tố | Ví dụ |
|---|---|---|
| Bộ phát 1, 2… | `-TX1`, `-TX2` | `MM-WMIC-RODE-PRO-01-TX1` |
| Bộ thu | `-RX` | `MM-WMIC-RODE-PRO-01-RX` |

Dán nhãn lên **từng món con**, để khi thất lạc biết ngay món đó thuộc bộ nào.

## 5. Thẻ nhớ

Giữ nguyên quy tắc hiện tại vì đã đồng bộ:

```
MM-SD-<DUNG LƯỢNG>-<LOẠI>-<SỐ>      VD: MM-SD-128GB-V30-15
```

## 6. Cách dùng bảng đổi mã (doi-ma-thiet-bi.csv)

| Cột | Ý nghĩa |
|---|---|
| Mã cũ | Mã đang dán trên máy |
| Mã mới | Mã theo quy tắc, dùng để in nhãn mới |
| Thuộc máy mẹ | Chỉ có ở dòng thiết bị con |
| Trạng thái / Ghi chú | Dòng ghi **"Cần xác nhận"** là chỗ model hoặc hãng được đoán từ tên máy. Cần đối chiếu với máy thật rồi sửa phần MODEL trong cột Mã mới |
| Đã dán nhãn mới | Đánh dấu khi đã dán nhãn |

**Thứ tự làm:**
1. Rà các dòng "Cần xác nhận" và sửa Mã mới cho đúng model thật.
2. Gửi lại file. Database sẽ được đổi mã một lần (cả lịch sử dự án), và mã cũ vẫn được giữ để tra cứu.
3. In nhãn mới và dán dần. Máy nào về kho thì dán luôn, rồi đánh dấu cột cuối.
