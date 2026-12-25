<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class UploadController extends Controller
{
    /**
     * Allowed file types for different categories
     */
    private const ALLOWED_TYPES = [
        'image' => ['jpg', 'jpeg', 'png', 'gif', 'webp'],
        'design' => ['pes', 'emb', 'dst', 'png', 'jpg', 'jpeg', 'webp'], // anh thiet ke: nhan, don se On Hold (xem KiemTraFileEmb)
    ];

    /**
     * Max file sizes (in bytes)
     */
    private const MAX_SIZES = [
        'image' => 10 * 1024 * 1024,  // 10MB
        'design' => 50 * 1024 * 1024, // 50MB
    ];

    /**
     * Upload a file (image or design file)
     * 
     * @param Request $request
     * @return JsonResponse
     */
    public function uploadFile(Request $request): JsonResponse
    {
        try {
            $validator = Validator::make($request->all(), [
                'file' => 'required|file',
                'type' => 'required|in:mockup,design',
                'order_id' => 'nullable|integer',
            ]);

            if ($validator->fails()) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'success' => false,
                    'message' => 'Validation failed',
                    'errors' => $validator->errors()
                ], HttpCode::BAD_REQUEST);
            }

            $file = $request->file('file');
            $type = $request->input('type');
            $orderId = $request->input('order_id');

            // Determine category based on type
            $category = $type === 'mockup' ? 'image' : 'design';

            // Validate file extension
            $extension = strtolower($file->getClientOriginalExtension());
            $allowedExtensions = self::ALLOWED_TYPES[$category];

            if (!in_array($extension, $allowedExtensions)) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'success' => false,
                    'message' => "Invalid file type. Allowed: " . implode(', ', $allowedExtensions),
                ], HttpCode::BAD_REQUEST);
            }

            // Validate file size
            $maxSize = self::MAX_SIZES[$category];
            if ($file->getSize() > $maxSize) {
                $maxSizeMB = $maxSize / (1024 * 1024);
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'success' => false,
                    'message' => "File too large. Maximum size: {$maxSizeMB}MB",
                ], HttpCode::BAD_REQUEST);
            }

            // Generate unique filename
            $timestamp = now()->format('Ymd_His');
            $uuid = Str::random(8);
            $originalName = pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME);
            $safeName = preg_replace('/[^a-zA-Z0-9_-]/', '_', $originalName);
            $safeName = substr($safeName, 0, 50); // Limit length

            // Build folder and filename
            $folder = $type === 'mockup' ? 'mockups' : 'pes_files';
            if ($orderId) {
                $filename = "{$folder}/{$orderId}_{$safeName}_{$timestamp}_{$uuid}.{$extension}";
            } else {
                $filename = "{$folder}/{$safeName}_{$timestamp}_{$uuid}.{$extension}";
            }

            // Upload to B2
            $contents = file_get_contents($file->getRealPath());
            Storage::disk('b2')->put($filename, $contents, 'public');

            // Generate URL
            $url = env('B2_URL', 'https://s3.us-east-005.backblazeb2.com') . '/' . env('B2_BUCKET', 'Lemiex-Fulfillment') . '/' . $filename;

            Log::info('File uploaded successfully', [
                'type' => $type,
                'filename' => $filename,
                'size' => $file->getSize(),
                'url' => $url
            ]);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'success' => true,
                'message' => 'File uploaded successfully',
                'data' => [
                    'url' => $url,
                    'filename' => $filename,
                    'original_name' => $file->getClientOriginalName(),
                    'size' => $file->getSize(),
                    'type' => $type,
                ]
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('File upload failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'success' => false,
                'message' => 'File upload failed',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }
}
