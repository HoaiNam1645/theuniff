<?php

/*
| Doc file EMB (Wilcom) bang chuong trinh Go `embconv` de lay so mui, so mau
| va tinh tien ngay khi len don — khong cho PES/DST.
|
| enabled = true  : luong EMB. Khong chuyen PES -> DST/JSON luc tao don; phi
|                   tinh tu so mui doc trong EMB; thanh toan khong doi PES.
| enabled = false : luong PES cu (mac dinh, dang chay tren production).
*/

return [
    'enabled' => (bool) env('EMBCONV_ENABLED', false),

    // CHUYEN TIEP (tam thoi): don tao TRUOC moc nay (UTC, 'Y-m-d H:i:s' — luc deploy luong EMB)
    // van theo luong PES khi SUA DON (nhan + convert PES), hien PES/DST va export-urls tra PES.
    // Thanh toan / confirm KHONG doi theo moc nay. De trong = moi don theo `enabled`.
    'since' => env('EMBCONV_SINCE'),

    // File chay embconv (Linux: bin/embconv-linux-amd64, Mac: build bang `go build`).
    'bin' => env('EMBCONV_BIN', '/opt/embconv/embconv'),

    // IMPORT.DLL cua Wilcom — chi can cho lenh pes/png; lenh info khong can.
    'dll' => env('EMBCONV_DLL', '/opt/embconv/IMPORT.DLL'),

    'timeout' => (int) env('EMBCONV_TIMEOUT', 60),

    // Anh xem truoc (luu B2 info_images/..._emb.png, link o dong `{mat}_pdf` nhu luong PES).
    'preview_size' => (int) env('EMBCONV_PREVIEW_SIZE', 1200),
    // Rong = nen trong suot (nhu anh info_images cua pes-api). Dat vd 'ffffff' neu can nen trang.
    'preview_bg' => env('EMBCONV_PREVIEW_BG', ''),

    // Gioi han tai file EMB (MB) — trung voi gioi han cua embconv.
    'max_mb' => (int) env('EMBCONV_MAX_MB', 64),
];
