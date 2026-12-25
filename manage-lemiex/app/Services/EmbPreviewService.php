<?php

namespace App\Services;

use App\Models\OrderItem;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class EmbPreviewService
{
    private const SIDES = ['front', 'back', 'sleeve_left', 'sleeve_right'];
    private const MAX_BYTES = 50 * 1024 * 1024;

    public function ensurePreviewsForItem(OrderItem $item): array
    {
        $item->loadMissing(['metas', 'designs.items']);
        $created = [];

        $design = $item->designs->first();
        if ($design) {
            foreach ($design->items as $designItem) {
                $side = (string) $designItem->type;
                $url = trim((string) $designItem->file_path);
                if (!in_array($side, self::SIDES, true) || !$this->looksLikeEmb($designItem->file_name, $url)) {
                    continue;
                }

                $preview = $this->ensurePreview($url, (int) $item->id, $side);
                if ($preview) {
                    $created[$side] = $preview;
                }
            }
        }

        foreach ($item->metas as $meta) {
            if (!preg_match('/^(front|back|sleeve_left|sleeve_right)_emb$/', (string) $meta->meta_key, $m)) {
                continue;
            }

            $url = trim((string) $meta->meta_value);
            if ($url === '') {
                continue;
            }

            $preview = $this->ensurePreview($url, (int) $item->id, $m[1]);
            if ($preview) {
                $created[$m[1]] = $preview;
            }
        }

        return $created;
    }

    private function looksLikeEmb(?string $fileName, ?string $url): bool
    {
        return (bool) preg_match('/\.emb($|[?#\s])/', strtolower(($fileName ?? '') . ' ' . ($url ?? '')));
    }

    public function previewRoute(int $itemId, string $side): string
    {
        return url("/api/designs/items/{$itemId}/emb-preview/{$side}");
    }

    /** Link anh xem truoc da biet (cache 30 ngay) — khong goi B2. */
    public static function cachedPreviewUrl(string $sourceUrl, int $itemId, string $side): ?string
    {
        return \Illuminate\Support\Facades\Cache::get(self::cacheKey($sourceUrl, $itemId, $side));
    }

    public static function rememberPreviewUrl(string $sourceUrl, int $itemId, string $side, string $previewUrl): void
    {
        \Illuminate\Support\Facades\Cache::put(self::cacheKey($sourceUrl, $itemId, $side), $previewUrl, now()->addDays(30));
    }

    private static function cacheKey(string $sourceUrl, int $itemId, string $side): string
    {
        return 'emb_preview:' . md5($sourceUrl . '|' . $itemId . '|' . $side);
    }

    public function existingPreviewUrl(string $sourceUrl, int $itemId, string $side): ?string
    {
        if ($daBiet = self::cachedPreviewUrl($sourceUrl, $itemId, $side)) {
            return $daBiet;
        }
        foreach (['jpg', 'png', 'bmp', 'gif'] as $ext) {
            $path = $this->previewPath($sourceUrl, $itemId, $side, $ext);
            if (Storage::disk('b2')->exists($path)) {
                $url = $this->b2Url($path);
                self::rememberPreviewUrl($sourceUrl, $itemId, $side, $url);
                return $url;
            }
        }

        return null;
    }

    public function ensurePreview(string $sourceUrl, int $itemId, string $side, ?string $binary = null): ?string
    {
        if (!in_array($side, self::SIDES, true)) {
            return null;
        }

        $existing = $this->existingPreviewUrl($sourceUrl, $itemId, $side);
        if ($existing) {
            return $existing;
        }

        $binary ??= $this->downloadEmbBinary($sourceUrl);
        $image = $this->extractBestEmbeddedImage($binary);
        if (!$image) {
            Log::info('No EMB preview image found', [
                'item_id' => $itemId,
                'side' => $side,
                'source_url' => $sourceUrl,
            ]);
            return null;
        }

        $path = $this->previewPath($sourceUrl, $itemId, $side, $image['extension']);
        Storage::disk('b2')->put($path, $image['data'], [
            'visibility' => 'public',
            'ContentType' => $image['mime'],
        ]);

        $url = $this->b2Url($path);
        self::rememberPreviewUrl($sourceUrl, $itemId, $side, $url);

        return $url;
    }

    private function previewPath(string $sourceUrl, int $itemId, string $side, string $extension): string
    {
        return "emb_previews/{$itemId}_{$side}_" . substr(sha1($sourceUrl), 0, 16) . ".{$extension}";
    }

    private function b2Url(string $path): string
    {
        return rtrim(env('B2_URL', 'https://s3.us-east-005.backblazeb2.com'), '/')
            . '/' . trim(env('B2_BUCKET', 'Lemiex-Fulfillment'), '/')
            . '/' . ltrim($path, '/');
    }

    private function downloadEmbBinary(string $url): string
    {
        $response = Http::timeout(30)->get($this->directDownloadUrl($url));
        if (!$response->successful()) {
            throw new \RuntimeException("Cannot download EMB file: HTTP {$response->status()}");
        }

        $body = $response->body();
        if (strlen($body) > self::MAX_BYTES) {
            throw new \RuntimeException('EMB file is too large for preview extraction');
        }

        return $body;
    }

    private function directDownloadUrl(string $url): string
    {
        if (!str_contains($url, 'drive.google.com')) {
            return $url;
        }

        if (
            preg_match('~/file/d/([-\w]+)~', $url, $m)
            || preg_match('~[?&]id=([-\w]+)~', $url, $m)
            || preg_match('~/d/([-\w]+)~', $url, $m)
        ) {
            return "https://drive.google.com/uc?export=download&id={$m[1]}";
        }

        throw new \RuntimeException('Cannot extract Google Drive file ID');
    }

    private function extractBestEmbeddedImage(string $binary): ?array
    {
        $payloads = array_merge([$binary], $this->extractOlePayloads($binary));
        $candidates = [];

        foreach ($payloads as $payload) {
            $candidates = array_merge(
                $candidates,
                $this->findJpegCandidates($payload),
                $this->findPngCandidates($payload),
                $this->findBmpCandidates($payload)
            );
        }

        $best = null;
        foreach ($candidates as $candidate) {
            $info = @getimagesizefromstring($candidate['data']);
            if (!$info || empty($info[0]) || empty($info[1])) {
                continue;
            }

            $decoded = @imagecreatefromstring($candidate['data']);
            if (!$decoded) {
                continue;
            }
            imagedestroy($decoded);

            $area = (int) $info[0] * (int) $info[1];
            if ($area < 400) {
                continue;
            }

            $score = $area + min(strlen($candidate['data']), 1_000_000);
            if (!$best || $score > $best['score']) {
                $best = [
                    'data' => $candidate['data'],
                    'extension' => $candidate['extension'],
                    'mime' => $info['mime'] ?? image_type_to_mime_type($info[2]),
                    'score' => $score,
                ];
            }
        }

        return $best ? ['data' => $best['data'], 'extension' => $best['extension'], 'mime' => $best['mime']] : null;
    }

    private function extractOlePayloads(string $binary): array
    {
        if (!str_starts_with($binary, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1")) {
            return [];
        }

        try {
            $sectorSize = 1 << $this->u16($binary, 30);
            $fatSectorCount = $this->u32($binary, 44);
            $directoryStart = $this->u32($binary, 48);
            $miniCutoff = $this->u32($binary, 56);
            $miniFatStart = $this->u32($binary, 60);
            $miniFatSectorCount = $this->u32($binary, 64);
            if (!in_array($sectorSize, [512, 4096], true) || $fatSectorCount <= 0) {
                return [];
            }

            $fatSectorIds = [];
            for ($i = 0; $i < 109; $i++) {
                $sector = $this->u32($binary, 76 + ($i * 4));
                if ($sector !== 0xFFFFFFFF) {
                    $fatSectorIds[] = $sector;
                }
            }

            $fat = [];
            foreach (array_slice($fatSectorIds, 0, $fatSectorCount) as $sector) {
                $data = $this->sector($binary, $sector, $sectorSize);
                for ($offset = 0; $offset + 4 <= strlen($data); $offset += 4) {
                    $fat[] = $this->u32($data, $offset);
                }
            }

            $entries = [];
            $root = null;
            $directoryData = $this->chain($binary, $directoryStart, $fat, $sectorSize);
            for ($offset = 0; $offset + 128 <= strlen($directoryData); $offset += 128) {
                $entry = substr($directoryData, $offset, 128);
                $nameLength = $this->u16($entry, 64);
                $type = ord($entry[66] ?? "\0");
                if ($nameLength < 2 || $type === 0) {
                    continue;
                }
                $row = [
                    'type' => $type,
                    'start' => $this->u32($entry, 116),
                    'size' => $this->u64($entry, 120),
                ];
                $entries[] = $row;
                if ($type === 5) {
                    $root = $row;
                }
            }

            $miniFat = [];
            if ($miniFatSectorCount > 0) {
                $miniFatData = $this->chain($binary, $miniFatStart, $fat, $sectorSize, $miniFatSectorCount * $sectorSize);
                for ($offset = 0; $offset + 4 <= strlen($miniFatData); $offset += 4) {
                    $miniFat[] = $this->u32($miniFatData, $offset);
                }
            }
            $miniStream = $root ? $this->chain($binary, $root['start'], $fat, $sectorSize, min($root['size'], self::MAX_BYTES)) : '';

            $payloads = [];
            foreach ($entries as $entry) {
                if ($entry['type'] !== 2 || $entry['size'] <= 0 || $entry['size'] > self::MAX_BYTES) {
                    continue;
                }
                $stream = ($entry['size'] < $miniCutoff && $miniStream !== '' && $miniFat)
                    ? $this->miniChain($miniStream, $entry['start'], $miniFat, 64, $entry['size'])
                    : $this->chain($binary, $entry['start'], $fat, $sectorSize, $entry['size']);
                if ($stream === '') {
                    continue;
                }
                $payloads[] = $stream;
                foreach ([0, 4, 8, 12, 16] as $offset) {
                    $compressed = substr($stream, $offset);
                    if (strlen($compressed) >= 8 && $compressed[0] === "\x78") {
                        $decompressed = @gzuncompress($compressed);
                        if (is_string($decompressed) && $decompressed !== '' && strlen($decompressed) <= self::MAX_BYTES) {
                            $payloads[] = $decompressed;
                        }
                    }
                }
            }
            return $payloads;
        } catch (\Throwable $e) {
            Log::debug('Failed to inspect EMB OLE payloads', ['error' => $e->getMessage()]);
            return [];
        }
    }

    private function sector(string $binary, int $sector, int $sectorSize): string
    {
        $offset = 512 + ($sector * $sectorSize);
        return $offset >= 512 && $offset < strlen($binary) ? substr($binary, $offset, $sectorSize) : '';
    }

    private function chain(string $binary, int $start, array $fat, int $sectorSize, ?int $limit = null): string
    {
        $data = '';
        $seen = [];
        $sector = $start;
        while ($sector !== 0xFFFFFFFE && $sector !== 0xFFFFFFFF && isset($fat[$sector]) && !isset($seen[$sector])) {
            $seen[$sector] = true;
            $data .= $this->sector($binary, $sector, $sectorSize);
            if ($limit !== null && strlen($data) >= $limit) {
                return substr($data, 0, $limit);
            }
            if (strlen($data) > self::MAX_BYTES) {
                return substr($data, 0, self::MAX_BYTES);
            }
            $sector = $fat[$sector];
        }
        return $limit !== null ? substr($data, 0, $limit) : $data;
    }

    private function miniChain(string $miniStream, int $start, array $miniFat, int $miniSectorSize, int $size): string
    {
        $data = '';
        $seen = [];
        $sector = $start;
        while ($sector !== 0xFFFFFFFE && $sector !== 0xFFFFFFFF && isset($miniFat[$sector]) && !isset($seen[$sector])) {
            $seen[$sector] = true;
            $data .= substr($miniStream, $sector * $miniSectorSize, $miniSectorSize);
            if (strlen($data) >= $size) {
                return substr($data, 0, $size);
            }
            $sector = $miniFat[$sector];
        }
        return substr($data, 0, $size);
    }

    private function u16(string $data, int $offset): int
    {
        return $offset + 2 <= strlen($data) ? unpack('v', substr($data, $offset, 2))[1] : 0;
    }

    private function u32(string $data, int $offset): int
    {
        return $offset + 4 <= strlen($data) ? unpack('V', substr($data, $offset, 4))[1] : 0;
    }

    private function u64(string $data, int $offset): int
    {
        if ($offset + 8 > strlen($data)) {
            return 0;
        }
        $parts = unpack('Vlow/Vhigh', substr($data, $offset, 8));
        return ($parts['high'] ?? 0) > 0 ? self::MAX_BYTES + 1 : (int) ($parts['low'] ?? 0);
    }

    private function findJpegCandidates(string $binary): array
    {
        $candidates = [];
        $offset = 0;
        while (($start = strpos($binary, "\xFF\xD8\xFF", $offset)) !== false) {
            $end = strpos($binary, "\xFF\xD9", $start + 3);
            if ($end === false) {
                break;
            }
            $candidates[] = ['extension' => 'jpg', 'data' => substr($binary, $start, $end - $start + 2)];
            $offset = $end + 2;
        }
        return $candidates;
    }

    private function findPngCandidates(string $binary): array
    {
        $candidates = [];
        $offset = 0;
        $signature = "\x89PNG\r\n\x1A\n";
        while (($start = strpos($binary, $signature, $offset)) !== false) {
            $iend = strpos($binary, 'IEND', $start + 8);
            if ($iend === false) {
                break;
            }
            $candidates[] = ['extension' => 'png', 'data' => substr($binary, $start, $iend - $start + 8)];
            $offset = $iend + 8;
        }
        return $candidates;
    }

    private function findBmpCandidates(string $binary): array
    {
        $candidates = [];
        $offset = 0;
        while (($start = strpos($binary, 'BM', $offset)) !== false) {
            if (strlen($binary) < $start + 6) {
                break;
            }
            $size = unpack('V', substr($binary, $start + 2, 4))[1] ?? 0;
            if ($size > 54 && $size <= self::MAX_BYTES && strlen($binary) >= $start + $size) {
                $candidates[] = ['extension' => 'bmp', 'data' => substr($binary, $start, $size)];
            }
            $offset = $start + 2;
        }
        return $candidates;
    }
}
