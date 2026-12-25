<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use RuntimeException;

/**
 * Doc file EMB bang chuong trinh Go `embconv` (chay thang tren may, khong qua API).
 *
 *   embconv info a.EMB  ->  {"info": {stitch_count, color_count, trims, width_mm, ...}, "colors": [...]}
 *
 * Moi lan doc chi mat vai chuc mili giay nen goi thang trong job tao don duoc.
 */
class EmbConvService
{
    public static function enabled(): bool
    {
        return (bool) config('embconv.enabled');
    }

    /** @var array<int,bool> ket qua dungLuongEmb theo ma don (trong 1 request / job) */
    private static array $luongTheoDon = [];

    /**
     * DON NAY theo luong EMB khong (thay enabled() o cho SUA DON / HIEN THI cua mot don cu the).
     * Don tao TRUOC moc `embconv.since` (luc deploy luong EMB) van theo luong PES cu: sua don nhan
     * va convert PES, hien PES/DST, export-urls tra PES. KHONG dung cho thanh toan / confirm.
     * TAM THOI: het don cu thi xoa EMBCONV_SINCE (ham tra ve dung bang enabled()).
     *
     * @param \App\Models\Order|int|null $order
     */
    public static function dungLuongEmb($order = null): bool
    {
        if (!self::enabled()) {
            return false;
        }
        $moc = self::mocChuyenLuong();
        if (!$moc || $order === null) {
            return true;
        }
        if ($order instanceof \App\Models\Order) {
            return !$order->created_at || $order->created_at->greaterThanOrEqualTo($moc);
        }
        $id = (int) $order;
        if (!array_key_exists($id, self::$luongTheoDon)) {
            $taoLuc = \App\Models\Order::withTrashed()->whereKey($id)->value('created_at');
            self::$luongTheoDon[$id] = !$taoLuc || \Carbon\Carbon::parse($taoLuc, 'UTC')->greaterThanOrEqualTo($moc);
        }

        return self::$luongTheoDon[$id];
    }

    /** Moc chuyen luong (UTC) hoac null khi khong dat / sai dinh dang. */
    public static function mocChuyenLuong(): ?\Carbon\Carbon
    {
        $moc = config('embconv.since');
        if (!$moc) {
            return null;
        }
        try {
            return \Carbon\Carbon::parse($moc, 'UTC');
        } catch (\Throwable $e) {
            return null;
        }
    }

    /**
     * Don co san file PES / DST (don cu tu luong PES) khong. Luong EMB van HIEN va cho sua cac file
     * nay o nhung don do; don moi (chi EMB) khong co nen tu an.
     *
     * @param \App\Models\Order|int $order
     */
    public static function donCoPesDst($order): bool
    {
        $mat = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'];
        $khoa = array_merge($mat, array_map(fn ($m) => $m . '_dst', $mat));
        if ($order instanceof \App\Models\Order && $order->relationLoaded('items')) {
            foreach ($order->items as $item) {
                if ($item->relationLoaded('metas')
                    && $item->metas->contains(fn ($m) => in_array($m->meta_key, $khoa, true) && !empty($m->meta_value))) {
                    return true;
                }
            }
            if ($order->items->every(fn ($i) => $i->relationLoaded('metas'))) {
                return false;
            }
        }
        $id = $order instanceof \App\Models\Order ? $order->id : (int) $order;

        return \App\Models\OrderItemMeta::query()
            ->join('order_items', 'order_items.id', '=', 'order_item_metas.order_item_id')
            ->where('order_items.order_id', $id)
            ->whereIn('order_item_metas.meta_key', $khoa)
            ->where('order_item_metas.meta_value', '<>', '')
            ->exists();
    }

    /** URL co duong dan ket thuc bang .emb khong. */
    public static function laFileEmb(?string $url): bool
    {
        if (empty($url)) {
            return false;
        }
        $path = (string) parse_url($url, PHP_URL_PATH);

        return (bool) preg_match('/\.emb$/i', urldecode($path));
    }

    /** Link Google Drive (drive.google.com / docs.google.com). */
    public static function laLinkDrive(?string $url): bool
    {
        $host = strtolower((string) parse_url((string) $url, PHP_URL_HOST));

        return in_array($host, ['drive.google.com', 'docs.google.com'], true);
    }

    /** Link THU MUC Drive — khong tai duoc thanh 1 file. */
    public static function laThuMucDrive(?string $url): bool
    {
        return self::laLinkDrive($url) && str_contains((string) $url, '/folders/');
    }

    /** ID file tu link Drive (/file/d/ID, ?id=ID, /d/ID) — giong luong PES. */
    public static function idFileDrive(?string $url): ?string
    {
        if (!self::laLinkDrive($url) || self::laThuMucDrive($url)) {
            return null;
        }
        if (preg_match('~/file/d/([-\w]+)~', (string) $url, $m)
            || preg_match('~[?&]id=([-\w]+)~', (string) $url, $m)
            || preg_match('~/d/([-\w]+)~', (string) $url, $m)) {
            return $m[1];
        }

        return null;
    }

    /**
     * Nguon EMB hop le: link truc tiep toi file .emb, hoac link Google Drive toi 1 file
     * (nhieu seller dung Drive — xu ly nhu PES: tai ve, dua len B2).
     */
    public static function laNguonEmb(?string $url): bool
    {
        if (!is_string($url) || $url === '') {
            return false;
        }
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true)) {
            return false;
        }

        return self::laFileEmb($url) || self::idFileDrive($url) !== null;
    }

    /** URL de tai file: Drive -> link tai truc tiep (giong PushFileJsonToBackblazeService). */
    public static function urlTai(string $url): string
    {
        $id = self::idFileDrive($url);

        return $id !== null ? "https://drive.google.com/uc?export=download&id={$id}" : $url;
    }

    /** Noi dung tai ve la trang HTML (Drive chua chia se / het quota / trang xac nhan). */
    private static function laTrangHtml(string $dauFile): bool
    {
        $dau = strtolower(ltrim(substr($dauFile, 0, 512)));

        return str_starts_with($dau, '<!doctype html') || str_starts_with($dau, '<html')
            || (str_starts_with($dau, '<') && str_contains($dau, '<html'));
    }

    /**
     * Tai file EMB tu link nguon (Google Drive, CDN, link truc tiep...) ve, kiem tra doc duoc nhu
     * EMB, roi dua len B2 `emb_files/{tenFile}` — giong luong PES dua moi file len B2 ten chuan.
     * Tra ve link B2. Loi (tai khong duoc / khong phai EMB) -> nem RuntimeException.
     */
    public function luuLenB2(string $url, string $tenFile): string
    {
        $tmp = tempnam(sys_get_temp_dir(), 'embb2_');
        try {
            $res = Http::timeout((int) config('embconv.timeout', 60))->retry(3, 500, throw: false)
                ->withOptions(['sink' => $tmp])->get(self::urlTai($url));
            if (!$res->successful()) {
                throw new RuntimeException("Tai file EMB loi HTTP {$res->status()}");
            }
            $noiDung = (string) file_get_contents($tmp);
            if ($noiDung === '' || self::laTrangHtml($noiDung)) {
                throw new RuntimeException('Link khong tai duoc file (Drive chua chia se cong khai?)');
            }
            $this->infoTuFile($tmp); // phai doc duoc nhu EMB

            $path = 'emb_files/' . $tenFile;
            if (!\Illuminate\Support\Facades\Storage::disk('b2')->put($path, $noiDung, 'public')) {
                throw new RuntimeException('B2 put tra ve false');
            }

            return rtrim(env('B2_URL', 'https://s3.us-east-005.backblazeb2.com'), '/')
                . '/' . env('B2_BUCKET', 'Lemiex-Fulfillment') . '/' . $path;
        } finally {
            @unlink($tmp);
        }
    }

    /**
     * Tai file EMB tu URL ve thu muc tam roi doc thong tin.
     *
     * @return array{info: array, colors: array}
     * @throws RuntimeException khi tai loi hoac file EMB khong doc duoc
     */
    public function infoTuUrl(string $url): array
    {
        return $this->docTuUrl($url, false);
    }

    /**
     * Tai EMB mot lan, doc thong tin va (neu $kemAnh) ve anh xem truoc PNG.
     * Ve anh loi thi `png` = null — khong lam hong viec doc so mui.
     *
     * @return array{info: array, colors: array, png: ?string}
     */
    public function docTuUrl(string $url, bool $kemAnh = true): array
    {
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true)) {
            throw new RuntimeException('URL EMB khong hop le');
        }

        $tmp = tempnam(sys_get_temp_dir(), 'emb_');
        try {
            $res = Http::timeout((int) config('embconv.timeout', 60))
                ->withOptions(['sink' => $tmp])
                ->get(self::urlTai($url)); // Drive -> link tai truc tiep

            if (!$res->successful()) {
                throw new RuntimeException("Tai file EMB loi HTTP {$res->status()}");
            }

            clearstatcache(true, $tmp);
            $size = (int) @filesize($tmp);
            if ($size === 0) {
                throw new RuntimeException('File EMB rong');
            }
            if ($size > (int) config('embconv.max_mb', 64) * 1024 * 1024) {
                throw new RuntimeException('File EMB qua lon');
            }
            if (self::laTrangHtml((string) file_get_contents($tmp, false, null, 0, 512))) {
                throw new RuntimeException('Link khong tra ve file (Drive chua chia se cong khai?)');
            }

            $kq = $this->infoTuFile($tmp);
            // hash8 giong pes-api: 8 ky tu dau sha256 cua file goc.
            $kq['hash8'] = substr((string) hash_file('sha256', $tmp), 0, 8);
            $kq['png'] = null;
            $kq['preview_png'] = null;
            if ($kemAnh) {
                try {
                    $kq['png'] = $this->pngTuFile($tmp, (int) config('embconv.preview_size', 1200));
                    // Anh nho nhung vao JSON (pes-api nhung anh 400px, base64).
                    // image_data trong JSON: nen TRONG SUOT (khong truyen -bg), nhu pes-api.
                    $kq['preview_png'] = $this->pngTuFile($tmp, 400, null);
                } catch (\Throwable $e) {
                    \Illuminate\Support\Facades\Log::warning('EmbConv: khong ve duoc anh xem truoc', ['error' => $e->getMessage()]);
                }
            }

            return $kq;
        } finally {
            @unlink($tmp);
        }
    }

    /**
     * Ve anh xem truoc tu mui theu (giong TrueView). Can IMPORT.DLL de giai ma mui.
     *
     * @return string noi dung file PNG
     */
    /**
     * @param  string|null|false  $bg  mau nen (vd 'ffffff'); null = trong suot (khong truyen -bg);
     *                                 false = lay theo config embconv.preview_bg
     */
    public function pngTuFile(string $path, int $size = 1200, string|null|false $bg = false): string
    {
        $bin = (string) config('embconv.bin');
        $out = tempnam(sys_get_temp_dir(), 'embpng_');
        if ($bg === false) {
            $bg = config('embconv.preview_bg') ?: null;
        }
        $lenh = [$bin, 'png', $path, '-o', $out, '-size', (string) max(64, $size)];
        if ($bg !== null && $bg !== '') {
            $lenh[] = '-bg';
            $lenh[] = (string) $bg;
        }
        try {
            $r = Process::timeout((int) config('embconv.timeout', 60))
                ->env(['WILCOM_IMPORT_DLL' => (string) config('embconv.dll')])
                ->run($lenh);
            if ($r->failed()) {
                throw new RuntimeException('embconv png: ' . trim($r->errorOutput() ?: $r->output()));
            }
            $png = (string) @file_get_contents($out);
            if ($png === '' || !str_starts_with($png, "\x89PNG")) {
                throw new RuntimeException('embconv png: file anh rong');
            }

            return $png;
        } finally {
            @unlink($out);
        }
    }

    /**
     * Doc thu nhieu file EMB ngay luc nhan request (tao / sua don) de tu choi file hong.
     * Tai song song (Http::pool, moi dot 8 file), doc bang `embconv info` (vai chuc ms/file).
     *
     * @param  string[]  $urls
     * @return array<string, string|null> url => null (doc duoc) | ly do loi
     */
    public function kiemTraNhieuUrl(array $urls): array
    {
        $urls = array_values(array_unique(array_filter($urls, 'is_string')));
        $kq = [];
        $maxByte = (int) config('embconv.max_mb', 64) * 1024 * 1024;
        $timeout = (int) config('embconv.timeout', 60);

        foreach (array_chunk($urls, 8) as $dot) {
            $tmp = [];
            foreach ($dot as $i => $url) {
                $tmp[$i] = tempnam(sys_get_temp_dir(), 'embchk_');
            }

            try {
                $res = Http::pool(function ($pool) use ($dot, $tmp, $timeout) {
                    $ds = [];
                    foreach ($dot as $i => $url) {
                        $ds[] = $pool->as((string) $i)->timeout($timeout)
                            ->withOptions(['sink' => $tmp[$i]])->get(self::urlTai($url));
                    }
                    return $ds;
                });

                foreach ($dot as $i => $url) {
                    $r = $res[(string) $i] ?? null;
                    if (!$r instanceof \Illuminate\Http\Client\Response) {
                        $kq[$url] = 'không tải được file (lỗi kết nối)';
                        continue;
                    }
                    if (!$r->successful()) {
                        $kq[$url] = "không tải được file (HTTP {$r->status()})";
                        continue;
                    }
                    clearstatcache(true, $tmp[$i]);
                    $size = (int) @filesize($tmp[$i]);
                    if ($size === 0) {
                        $kq[$url] = 'file rỗng';
                        continue;
                    }
                    if ($size > $maxByte) {
                        $kq[$url] = 'file quá lớn';
                        continue;
                    }
                    if (self::laTrangHtml((string) file_get_contents($tmp[$i], false, null, 0, 512))) {
                        $kq[$url] = self::laLinkDrive($url)
                            ? 'link Google Drive chưa mở quyền chia sẻ (Anyone with the link) hoặc không phải file'
                            : 'link không trả về file EMB';
                        continue;
                    }
                    try {
                        $info = $this->infoTuFile($tmp[$i]);
                        $kq[$url] = ((int) ($info['info']['stitch_count'] ?? 0)) > 0
                            ? null
                            : 'file EMB không có mũi thêu';
                    } catch (\Throwable $e) {
                        $kq[$url] = 'file không phải EMB hợp lệ hoặc bị hỏng';
                    }
                }
            } finally {
                foreach ($tmp as $t) {
                    @unlink($t);
                }
            }
        }

        return $kq;
    }

    /**
     * Doc thong tin mot file EMB tren dia.
     *
     * @return array{info: array, colors: array}
     */
    public function infoTuFile(string $path): array
    {
        $bin = (string) config('embconv.bin');
        if (!is_file($bin) || !is_executable($bin)) {
            throw new RuntimeException("Khong tim thay embconv: {$bin}");
        }

        // Truyen mang tham so: ten file la gi cung khong chen duoc lenh vao shell.
        $r = Process::timeout((int) config('embconv.timeout', 60))
            ->env(['WILCOM_IMPORT_DLL' => (string) config('embconv.dll')])
            ->run([$bin, 'info', $path]);

        if ($r->failed()) {
            throw new RuntimeException('embconv: ' . trim($r->errorOutput() ?: $r->output()));
        }

        $data = json_decode($r->output(), true);
        if (!is_array($data) || !isset($data['info']['stitch_count'])) {
            throw new RuntimeException('embconv tra ve du lieu khong doc duoc');
        }

        return [
            'info' => $data['info'],
            'colors' => $data['colors'] ?? [],
        ];
    }

    /**
     * Cong thanh toan o luong EMB: mat nao co `{mat}_emb` ma chua co PES thi phai
     * doc duoc so mui tu EMB (switch > 0) — neu khong, phi so mui dang la $0.
     * Mat da co PES van di kiem tra PES/DST/JSON nhu cu.
     *
     * @param  \Illuminate\Support\Collection  $metas  metas cua mot item
     * @return string[] danh sach thieu, rong = du dieu kien
     */
    public static function matThieuSoMui(int $itemId, $metas): array
    {
        $thieu = [];
        foreach (['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'] as $mat) {
            $emb = $metas->firstWhere('meta_key', $mat . '_emb');
            if (!$emb || empty($emb->meta_value)) {
                continue;
            }
            $pes = $metas->firstWhere('meta_key', $mat);
            if ($pes && !empty($pes->meta_value)) {
                continue;
            }
            if (!self::laNguonEmb($emb->meta_value)) {
                $thieu[] = "Item#{$itemId}:{$mat}_emb (not an EMB file, cannot count stitches)";
            } elseif ((int) ($emb->switch ?? 0) <= 0) {
                $thieu[] = "Item#{$itemId}:{$mat}_emb (EMB not read yet, no stitch count)";
            } elseif ($emb->color_count === null) {
                // Doc EMB luon ghi color_count (co the = 0 khi chi co trang/den). NULL = chua doc mau.
                $thieu[] = "Item#{$itemId}:{$mat}_emb (EMB thread colors not read)";
            }
        }

        return $thieu;
    }

    /**
     * Luong EMB: cac vi tri theu co file EMB sai trong don -> KHONG duoc thanh toan,
     * ke ca admin bam "Thanh toan ngay" (force). Gom:
     *   - danh dau `{mat}_emb_loi` (anh / link khac / thieu file / khong doc duoc), xem
     *     OrderProcessingService::danhDauFileKhongPhaiEmb;
     *   - mat chi co EMB ma chua doc duoc so mui / mau (matThieuSoMui).
     * Hang IN bo qua. Item No Design chua co file thi khong chan (Lemiex tu lam file), nhung da co
     * file EMB sai o mat nao thi van chan. Tra [] khi tat luong EMB.
     *
     * @return string[] "Item #id · mat: ly do"
     */
    public static function viTriEmbSai(\App\Models\Order $order): array
    {
        if (!self::enabled()) {
            return [];
        }
        $sai = [];
        $order->loadMissing('items.metas');
        foreach ($order->items as $item) {
            if ($item->method === \App\Enums\ProductCategoryType::PRINT) {
                continue;
            }
            $metas = $item->metas;
            foreach ($metas as $m) {
                if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_emb_loi$/', (string) $m->meta_key, $k)
                    && !self::laMatNoDesign($metas, $k[1])) {
                    $sai[$item->id . $k[1]] = "Item #{$item->id} · {$k[1]}: {$m->meta_value}";
                }
            }
            foreach (self::matThieuSoMui($item->id, $metas) as $dong) {
                if (preg_match('/:(\w+?)_emb \((.+)\)$/', $dong, $k) && !isset($sai[$item->id . $k[1]])
                    && !self::laMatNoDesign($metas, $k[1])) {
                    $sai[$item->id . $k[1]] = "Item #{$item->id} · {$k[1]}: {$k[2]}";
                }
            }
        }

        return array_values($sai);
    }

    /**
     * Mat No Design CHUA co file theu that -> khong duoc thanh toan (ke ca admin ep) => khong vao san xuat.
     * "Co file theu" = PES (meta `{mat}`) hoac EMB da doc duoc so mui (`{mat}_emb`.switch > 0).
     * Anh mau seller gui kem o mat No Design KHONG tinh.
     * Don cu chi co co cap item (khong co `{mat}_no_design`): chan khi khong mat nao co file theu.
     * Ap dung ca luong PES lan EMB.
     *
     * @return string[] "Item #id · mat: ..."
     */
    public static function matNoDesignChuaCoFile(\App\Models\Order $order): array
    {
        $order->loadMissing('items.metas');
        $hau = \App\Services\OrderService::META_NO_DESIGN;
        $out = [];
        foreach ($order->items as $item) {
            if ($item->method === \App\Enums\ProductCategoryType::PRINT) {
                continue;
            }
            $metas = $item->metas->keyBy('meta_key');
            $coFile = function (string $mat) use ($metas): bool {
                $pes = $metas->get($mat);
                $emb = $metas->get($mat . '_emb');
                return ($pes && !empty($pes->meta_value))
                    || ($emb && !empty($emb->meta_value) && (int) $emb->switch > 0);
            };
            $matNd = $metas->keys()->filter(fn ($k) => preg_match('/^(front|back|sleeve_left|sleeve_right|neck)' . $hau . '$/', (string) $k))
                ->filter(fn ($k) => !empty($metas[$k]->meta_value))
                ->map(fn ($k) => substr((string) $k, 0, -strlen($hau)));

            if ($matNd->isNotEmpty()) {
                foreach ($matNd as $mat) {
                    if (!$coFile($mat)) {
                        $out[] = "Item #{$item->id} · {$mat}: No Design — chưa có file thêu";
                    }
                }
            } elseif ($item->is_no_design) {
                $coMatNao = collect(['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])->contains(fn ($m) => $coFile($m));
                if (!$coMatNao) {
                    $out[] = "Item #{$item->id}: No Design — chưa có file thêu";
                }
            }
        }

        return $out;
    }

    /** Mat duoc chon No Design (co `{mat}_no_design`). */
    public static function laMatNoDesign($metas, string $mat): bool
    {
        return $metas->contains(fn ($m) => (string) $m->meta_key === $mat . \App\Services\OrderService::META_NO_DESIGN && !empty($m->meta_value));
    }

    /** Item co it nhat mot mat EMB da doc duoc so mui. */
    public static function coEmbDaDoc($metas): bool
    {
        return $metas->contains(fn ($m) => str_ends_with((string) $m->meta_key, '_emb')
            && !empty($m->meta_value)
            && (int) ($m->switch ?? 0) > 0);
    }
}
