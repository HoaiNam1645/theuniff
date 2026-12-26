<?php

namespace App\Services;

use App\Exceptions\InvalidPesFileException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Log;
use GuzzleHttp\Client;
use Exception;
use Illuminate\Support\Facades\Http;

class PushFileJsonToBackblazeService
{
    protected $accountId;
    protected $appId;
    protected $applicationKey;
    protected $authToken;
    protected $apiUrl;

    /**
     * Constructor - Using Laravel Storage for B2
     */
    public function __construct()
    {
        // Using Laravel Storage disk 'b2' - no manual authorization needed
    }

    /**
     * Extract File ID from Google Drive URL
     */
    private function getFileId($link)
    {
        // TH1: Dạng /file/d/FILE_ID/
        if (preg_match('/\/d\/([a-zA-Z0-9_-]+)/', $link, $matches)) {
            return $matches[1];
        }

        // TH2: Dạng ?id=FILE_ID
        if (preg_match('/[?&]id=([a-zA-Z0-9_-]+)/', $link, $matches)) {
            return $matches[1];
        }

        return null;
    }

    /**
     * List all buckets
     */
    public function listBuckets()
    {
        $client = new Client();
        $url = $this->apiUrl . '/b2api/v2/b2_list_buckets';
        $headers = [
            'Authorization' => $this->authToken
        ];
        $data = [
            'accountId' => $this->accountId,
            'bucketName' => env('B2_BUCKET'),
        ];

        $response = $client->request('POST', $url, [
            'headers' => $headers,
            'json' => $data
        ]);

        if ($response->getStatusCode() == 200) {
            return json_decode($response->getBody(), true);
        } else {
            throw new Exception("Failed to list buckets: " . $response->getBody());
        }
    }

    /**
     * Get Bucket ID by bucket name
     */
    public function getBucketIdByName($bucketName)
    {
        $buckets = $this->listBuckets();

        if (isset($buckets['buckets'])) {
            $filtered = array_filter($buckets['buckets'], fn($bucket) => $bucket['bucketName'] === $bucketName);
            $firstMatch = reset($filtered);
            return $firstMatch ? $firstMatch['bucketId'] : null;
        }

        throw new Exception("Bucket with name '$bucketName' not found.");
    }

    /**
     * Upload PES file from any URL to B2 with new filename
     * Supports: Google Drive, B2, HTTP/HTTPS URLs
     * 
     * @param string $sourceUrl Source URL (Google Drive, B2, or any HTTP URL)
     * @param string $fileName Target filename
     * @param string $bucket_name Bucket name (not used with Laravel Storage)
     * @return array ['fileName' => B2 URL, 'raw' => response data]
     */
    public function pushPesToBlaze($sourceUrl, $fileName, $bucket_name)
    {
        $body = $this->readSourceBody($sourceUrl, $bucket_name);

        // A real PES design file always starts with "#PES" ("#PEC" for the embedded
        // variant). Anything else — an EMB file put in the PES field, an image, a
        // Google Drive permission/quota HTML page — must be rejected here: stored as
        // .pes it would be converted into a garbage stitch count and mispriced.
        $magic = substr($body, 0, 4);
        if ($magic !== '#PES' && $magic !== '#PEC') {
            $printableMagic = preg_replace('/[^\x20-\x7E]/', '?', $magic);
            Log::error('Rejected non-PES file in PES field', [
                'source_url' => $sourceUrl,
                'file_name' => $fileName,
                'magic_bytes' => $printableMagic,
                'size' => strlen($body),
            ]);
            throw new InvalidPesFileException(
                "File in PES field is not a valid PES design file (starts with '{$printableMagic}', expected '#PES'). Source: {$sourceUrl}"
            );
        }

        // Upload to B2 using Laravel Storage
        $path = "pes_files/{$fileName}";
        Storage::disk('b2')->put($path, $body, 'public');

        // Get B2 public URL
        $b2Url = Storage::disk('b2')->url($path);

        Log::info('Uploaded PES to B2', [
            'source_url' => $sourceUrl,
            'b2_path' => $path,
            'b2_url' => $b2Url,
            'file_name' => $fileName
        ]);

        return [
            'fileName' => $b2Url,
            'raw' => [
                'sourceUrl' => $sourceUrl,
                'fileName' => $fileName,
                'b2Path' => $path,
                'storage' => 'b2'
            ]
        ];
    }

    /**
     * Read same-bucket files through Storage so a freshly uploaded B2 object is not
     * fetched again through the public CDN. Other URLs get short retries for 5xx errors.
     */
    private function readSourceBody(string $sourceUrl, string $bucketName): string
    {
        $bucketMarker = '/' . trim($bucketName, '/') . '/';
        $path = parse_url($sourceUrl, PHP_URL_PATH);

        if (str_contains($sourceUrl, 'backblazeb2.com') && is_string($path) && str_contains($path, $bucketMarker)) {
            $relativePath = urldecode(explode($bucketMarker, $path, 2)[1]);
            // The b2 disk already prepends its root (B2_PATH_PREFIX); drop it from the URL path.
            $root = trim((string) config('filesystems.disks.b2.root', ''), '/');
            if ($root !== '' && str_starts_with($relativePath, $root . '/')) {
                $relativePath = substr($relativePath, strlen($root) + 1);
            }
            $lastError = null;

            for ($attempt = 1; $attempt <= 3; $attempt++) {
                try {
                    return Storage::disk('b2')->get($relativePath);
                } catch (\Throwable $e) {
                    $lastError = $e;
                    if ($attempt < 3) {
                        usleep(500000 * $attempt);
                    }
                }
            }

            throw new \Exception(
                "Cannot read B2 file from storage path {$relativePath}: " . ($lastError?->getMessage() ?? 'unknown error'),
                previous: $lastError
            );
        }

        $downloadUrl = $this->getDownloadUrl($sourceUrl);
        $lastStatus = 0;
        $lastError = null;

        for ($attempt = 1; $attempt <= 3; $attempt++) {
            try {
                $response = Http::timeout(120)->get($downloadUrl);
                $lastStatus = $response->status();
                if ($response->ok()) {
                    return $response->body();
                }
            } catch (\Throwable $e) {
                $lastError = $e;
            }

            if ($attempt < 3) {
                usleep(500000 * $attempt);
            }
        }

        $detail = $lastError ? $lastError->getMessage() : "HTTP {$lastStatus}";
        throw new \Exception("Cannot download file from URL after 3 attempts: {$detail}. URL: {$downloadUrl}", previous: $lastError);
    }

    /**
     * Get direct download URL based on source type
     */
    private function getDownloadUrl(string $sourceUrl): string
    {
        // Google Drive URL
        if (str_contains($sourceUrl, 'drive.google.com')) {
            $fileId = $this->getFileId($sourceUrl);
            if (!$fileId) {
                throw new \Exception("Invalid Google Drive URL: Cannot extract file ID");
            }
            return "https://drive.google.com/uc?export=download&id=" . $fileId;
        }

        // B2 URL (already direct download) or any HTTP/HTTPS URL
        if (str_starts_with($sourceUrl, 'http://') || str_starts_with($sourceUrl, 'https://')) {
            return $sourceUrl;
        }

        throw new \Exception("Unsupported URL format: " . $sourceUrl);
    }

    // ... Các hàm khác trong file (listFileVersions, deleteFileVersion, etc.)
}
