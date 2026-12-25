"""
Boc dia chi nguoi nhan tu shipping label (dung cho Duplicate don Label Ship).

Chay bang python cua dich vu Lemiex-convert-file (co san pdfium, tesseract):
    <venv>/bin/python boc_dia_chi.py <label_url> <thu_muc_api_convert_file>
In ra 1 dong JSON: {ok, address{...}, raw_text, image (data URI JPEG), error}
Khong sua gi trong dich vu convert-file, chi import ham tai/ocr co san.
"""
import asyncio
import base64
import contextlib
import io
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parser import tach_dia_chi  # noqa: E402

ANH_RONG_TOI_DA = 1000


def _anh_data_uri(img) -> str:
    img = img.convert("L")
    if img.width > ANH_RONG_TOI_DA:
        cao = int(img.height * ANH_RONG_TOI_DA / img.width)
        img = img.resize((ANH_RONG_TOI_DA, cao))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


async def boc(url: str) -> dict:
    from PIL import Image
    from services.label_converter import download_label, extract_text_from_pdf, pdf_to_image

    data = await download_label(url)
    if data[:4] == b"%PDF":
        text = extract_text_from_pdf(data)
        img = pdf_to_image(data, dpi=300)
    else:
        # Label la anh (PNG/JPG)
        import pytesseract
        img = Image.open(io.BytesIO(data)).convert("RGB")
        text = pytesseract.image_to_string(img, config="--oem 3 --psm 6")

    return {
        "ok": True,
        "address": tach_dia_chi(text),
        "raw_text": text,
        "image": _anh_data_uri(img),
        "error": None,
    }


def main() -> int:
    if len(sys.argv) < 3:
        print(json.dumps({"ok": False, "error": "Thieu tham so: <label_url> <api_dir>"}))
        return 2
    url, api_dir = sys.argv[1], sys.argv[2]
    sys.path.insert(0, api_dir)
    try:
        # Thu vien in log ra stdout: day sang stderr de stdout chi con JSON
        with contextlib.redirect_stdout(sys.stderr):
            kq = asyncio.run(boc(url))
    except Exception as e:  # noqa: BLE001
        kq = {"ok": False, "address": tach_dia_chi(""), "raw_text": "", "image": None, "error": f"{type(e).__name__}: {e}"}
    print(json.dumps(kq, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
