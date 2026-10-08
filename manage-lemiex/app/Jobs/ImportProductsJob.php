<?php

namespace App\Jobs;

use App\Services\ProductService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class ImportProductsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 1;
    public $timeout = 600;

    protected string $filePath;

    public function __construct(string $filePath)
    {
        $this->filePath = $filePath;
    }

    public function handle(ProductService $productService): void
    {
        $fullPath = Storage::path($this->filePath);

        try {
            $parsed = $productService->parseCSV($fullPath);

            if (!$parsed['success']) {
                Log::error('ImportProductsJob: CSV parse failed', ['error' => $parsed['error']]);
                return;
            }

            $parsedData = $parsed['data'];

            if (empty($parsedData['rows'])) {
                Log::warning('ImportProductsJob: no valid rows found');
                return;
            }

            $results = $productService->importProducts($parsedData['rows']);

            if ($results['success']) {
                Log::info('ImportProductsJob: completed', $results['data']);
            } else {
                Log::error('ImportProductsJob: import failed', ['error' => $results['error']]);
            }
        } finally {
            Storage::delete($this->filePath);
        }
    }

    public function failed(\Throwable $exception): void
    {
        Log::error('ImportProductsJob: job failed', [
            'file' => $this->filePath,
            'error' => $exception->getMessage(),
        ]);
        Storage::delete($this->filePath);
    }
}
