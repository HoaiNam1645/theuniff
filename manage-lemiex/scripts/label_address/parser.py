"""
Tach dia chi NGUOI NHAN tu chu OCR cua shipping label (USPS/UPS/FedEx, ban My).

Khong phu thuoc thu vien ngoai de test duoc o bat ky dau. Ket qua chi la goi y:
nguoi dung luon so sanh voi anh label va sua truoc khi luu.
"""
import re

# "LIVERPOOL NY 13090", "BOSTON, MA 02127-1234"
_CITY_ST_ZIP = re.compile(r"^\s*(?P<city>[A-Za-z][A-Za-z .'\-]*?)[,\s]+(?P<state>[A-Z]{2})\s+(?P<zip>\d{5}(?:-\d{4})?)\b")
# Dong ket thuc khoi nguoi nhan / dong khong phai dia chi
_STOP = re.compile(r"TRACKING|USPS SHIP|^\s*\d{4}\s\d{4}\s\d{4}|POSTAGE|GROUND ADVANTAGE|PRIORITY MAIL|Mailed from|Created \d", re.I)
_SHIP_TO = re.compile(r"^\s*(SHIP\s*TO|TO)\s*:?\s*", re.I)


def _don_dong(s: str) -> str:
    """Bo ky tu rac OCR o dau dong: '2 ~=RACHAEL' -> 'RACHAEL', ': 114 SEA' -> '114 SEA'."""
    s = _SHIP_TO.sub("", s)
    s = re.sub(r"^[^A-Za-z0-9]+", "", s)
    # So le 1 chu so + ky hieu dinh lien truoc chu (vd "2 ~=RACHAEL")
    s = re.sub(r"^\d\s*[^A-Za-z0-9\s]+\s*(?=[A-Za-z])", "", s)
    s = re.sub(r"\s+", " ", s)
    return s.strip(" ,.;:-_=~|")


def tach_dia_chi(text: str) -> dict:
    lines = [l.rstrip() for l in (text or "").splitlines()]
    idx = [i for i, l in enumerate(lines) if _CITY_ST_ZIP.match(_don_dong(l) or "")]
    rong = {"name": "", "street1": "", "street2": "", "city": "", "state": "", "zip": "", "country": "US", "found": False}
    if not idx:
        return rong

    # Nguoi nhan: dong CITY ST ZIP cuoi cung truoc phan tracking. Neu co nhieu, dong dau la nguoi gui.
    tracking = next((i for i, l in enumerate(lines) if re.search(r"TRACKING", l, re.I)), len(lines))
    truoc_tracking = [i for i in idx if i < tracking]
    i = (truoc_tracking or idx)[-1]
    m = _CITY_ST_ZIP.match(_don_dong(lines[i]))

    # Cac dong ten/dia chi nam ngay tren, toi da 4 dong, dung o dong trong / dong nguoi gui / dong rac.
    tren = []
    j = i - 1
    while j >= 0 and len(tren) < 4:
        raw = lines[j]
        if j in idx or _STOP.search(raw):
            break
        sach = _don_dong(raw)
        if not sach:
            if tren:
                break
            j -= 1
            continue
        tren.insert(0, sach)
        j -= 1

    kq = dict(rong)
    kq.update({
        "city": m.group("city").strip().upper(),
        "state": m.group("state"),
        "zip": m.group("zip"),
        "found": True,
    })
    if tren:
        kq["name"] = tren[0]
        con_lai = tren[1:]
        if con_lai:
            kq["street1"] = con_lai[-1] if len(con_lai) == 1 else con_lai[0]
            if len(con_lai) > 1:
                kq["street2"] = " ".join(con_lai[1:])
    return kq
