# embconv: đọc EMB trên Linux

Một file chạy duy nhất (khoảng 7 MB, viết bằng Go). Server không cần cài Python, Wine hay thư viện nào.

| Lệnh | Kết quả |
|---|---|
| `embconv info a.EMB` | JSON: số mũi, cắt chỉ, kích thước, danh sách chỉ. Không cần `IMPORT.DLL`. |
| `embconv pes a.EMB -o a.pes` | File PES, có mã, tên và hãng chỉ |
| `embconv png a.EMB -o a.png` | Ảnh 2048×2048, nền trong suốt. Thêm `-bg ffffff` để có nền trắng, `-size` để đổi cỡ. |
| `embconv all a.EMB -o thu_muc` | Cả ba file |
| `embconv serve` | HTTP server tại `127.0.0.1:8400` |

## Cài lên server

Chọn `bin/embconv-linux-amd64` cho máy Intel/AMD (`uname -m` ra `x86_64`), hoặc `bin/embconv-linux-arm64` cho máy ARM (`aarch64`).

```bash
sudo mkdir -p /opt/embconv
sudo cp embconv-linux-amd64 /opt/embconv/embconv
sudo cp IMPORT.DLL /opt/embconv/
sudo chmod 755 /opt/embconv/embconv
sudo chmod 644 /opt/embconv/IMPORT.DLL
/opt/embconv/embconv all mau.EMB -o /tmp/thu
```

`IMPORT.DLL` lấy ở `wilcom/shell/BIN/IMPORT.DLL`. Chương trình chỉ đọc khóa giải mã trong file này, không chạy nó.
File thuộc bản quyền Wilcom: đừng để trong thư mục web công khai hay đưa lên git.
Nếu để ở chỗ khác, đặt biến `WILCOM_IMPORT_DLL` hoặc thêm `-dll /duong/dan/IMPORT.DLL`.

## Chạy như dịch vụ

`/etc/systemd/system/embconv.service`:

```ini
[Unit]
Description=embconv
After=network.target

[Service]
ExecStart=/opt/embconv/embconv serve
DynamicUser=yes
Restart=on-failure
MemoryMax=1G

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now embconv
```

Server không có đăng nhập, nên cứ để nó nghe ở `127.0.0.1` và cho web của bạn gọi vào.

## Gọi từ web

Gửi nội dung file EMB trong body của POST:

| Địa chỉ | Trả về |
|---|---|
| `/info` | JSON |
| `/pes?name=ten` | PES |
| `/png?size=2048&bg=ffffff` | PNG (bỏ `bg` thì nền trong suốt) |
| `/preview` | Ảnh JPEG 256×256 có sẵn trong EMB |

File hỏng hoặc không đọc được trả về mã 422 kèm lý do.

```python
import requests

emb = open('a.EMB', 'rb').read()
url = 'http://127.0.0.1:8400'
info = requests.post(url + '/info', data=emb).json()
pes = requests.post(url + '/pes', params={'name': 'a'}, data=emb).content
png = requests.post(url + '/png', data=emb).content
```

## Khác với Wilcom

- So trên 8 thiết kế có PES xuất từ Wilcom: số lần cắt chỉ và đổi màu giống hệt. Mỗi file 14.000–25.000 lệnh có 2–26 lệnh khác, gồm mũi khóa chỉ lệch 0,1–0,2 mm và vài mũi rất ngắn thừa hoặc thiếu.
- Khi mở lại PES bằng Wilcom, một vài màu có thể bị gán sang chỉ gần giống trong danh sách. PES do engine Wilcom xuất cũng có lúc bị vậy. Mã, tên và màu chỉ ghi trong file vẫn đúng.
- Mũi thêu lấy đúng như lần lưu cuối trong EMB. Chương trình không tính lại mũi như EmbroideryStudio.
- EMB mã hóa kiểu khác hai kiểu đã biết sẽ báo lỗi, không cho ra kết quả sai.
- Ảnh do chương trình tự vẽ, gần giống TrueView chứ không giống từng điểm ảnh. Mũi nối giữa các vật được ẩn như TrueView, nhưng vẫn có trong PES.

## Biên dịch lại

```bash
cd embconv
go test .
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o ../bin/embconv-linux-amd64 .
```

`emb_reader.py` là bản Python cũ, chỉ đọc thông tin và ảnh nhỏ.
