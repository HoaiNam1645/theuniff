"""Chay: python3 scripts/label_address/test_parser.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
from parser import tach_dia_chi  # noqa: E402

# Chu OCR that (da doi ten/dia chi khach) tu label USPS cua he thong
L1 = """UNITED STATES
Bad boslirenvice. USPS APIs
usps.com
US POSTAGE a
1 |b 0 oz Mailed from 76012
USPS GROUND ADVANTAGE™
ENCORE THREADS. Created 11/30/2026
ARLINGTON TX 76012 RDC 01
2 ~=JANE DOE
: 114 OCEAN DR
LIVERPOOL NY 13090
USPS TRACKING # USPS Ship
9200 1903 9047 0704 6439 23
T rach**43 rach**43 ae
"""

L2 = """UNITED STATES
US POSTAGE rn
0 lb 12 oz Mailed from 85713.

USPS GROUND ADVANTAGE™
ANNA STYLE CRAZY Created 08/19/2026
3210 S DODGE BLVD RDC 01
TUCSON AZ 85713

KIM SMITH
= 1909 MAIN RD
GRAPEVINE TX 76051
USPS TRACKING # USPS Ship
9200 1904 1238 0473 2010 75
"""

L3 = """USPS GROUND ADVANTAGE™
ANNA STYLE CRAZY Created 08/18/2026
3210 8 DODGE BLVD RDC 01
TUCSON AZ 85713
"% ELLEN BROWN
: 6779 E5THSTAPT4
BOSTON MA 02127
USPS TRACKING # USPS Ship
"""

L4 = """USPS PRIORITY MAIL
SENDER CO
1 FIRST ST
AUSTIN TX 78701
SHIP TO: JOHN ROE
ACME INC
55 ELM ST
APT 3B
SPRINGFIELD, IL 62704-1234
USPS TRACKING #
"""


class TachDiaChiTest(unittest.TestCase):
    def test_label_1_rac_dau_dong(self):
        kq = tach_dia_chi(L1)
        self.assertEqual(
            {k: kq[k] for k in ("name", "street1", "street2", "city", "state", "zip", "country")},
            {"name": "JANE DOE", "street1": "114 OCEAN DR", "street2": "", "city": "LIVERPOOL", "state": "NY", "zip": "13090", "country": "US"},
        )

    def test_label_2_dong_trong_ngan_cach(self):
        kq = tach_dia_chi(L2)
        self.assertEqual((kq["name"], kq["street1"], kq["city"], kq["state"], kq["zip"]),
                         ("KIM SMITH", "1909 MAIN RD", "GRAPEVINE", "TX", "76051"))

    def test_label_3_khong_lay_nguoi_gui(self):
        kq = tach_dia_chi(L3)
        self.assertEqual((kq["name"], kq["street1"], kq["city"], kq["state"], kq["zip"]),
                         ("ELLEN BROWN", "6779 E5THSTAPT4", "BOSTON", "MA", "02127"))

    def test_ship_to_nhieu_dong_va_zip4(self):
        kq = tach_dia_chi(L4)
        self.assertEqual((kq["name"], kq["street1"], kq["street2"], kq["city"], kq["state"], kq["zip"]),
                         ("JOHN ROE", "ACME INC", "55 ELM ST APT 3B", "SPRINGFIELD", "IL", "62704-1234"))

    def test_khong_doc_duoc(self):
        kq = tach_dia_chi("blurry ### nothing here")
        self.assertFalse(kq["found"])
        self.assertEqual(kq["country"], "US")
        self.assertEqual(tach_dia_chi("")["found"], False)


if __name__ == "__main__":
    unittest.main()
