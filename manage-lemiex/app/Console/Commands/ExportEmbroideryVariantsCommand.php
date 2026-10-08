<?php

namespace App\Console\Commands;

use App\Models\ProductVariant;
use Illuminate\Console\Command;

class ExportEmbroideryVariantsCommand extends Command
{
    protected $signature = 'export:embroidery-variants
                            {--output= : Output file path (default: storage/app/embroidery-variants-{timestamp}.csv)}';

    protected $description = 'Export embroidery product variants to CSV (Product, Size, Color, SKU)';

    public function handle(): int
    {
        $output = $this->option('output')
            ?: storage_path('app/embroidery-variants-' . date('Ymd-His') . '.csv');

        $dir = dirname($output);
        if (!is_dir($dir)) {
            mkdir($dir, 0775, true);
        }

        $handle = fopen($output, 'w');
        if ($handle === false) {
            $this->error("Cannot write to: {$output}");
            return self::FAILURE;
        }

        fwrite($handle, "\xEF\xBB\xBF");

        fputcsv($handle, ['Product', 'Size', 'Color', 'SKU']);

        $count = 0;
        ProductVariant::query()
            ->select([
                'product_variants.variant_id',
                'product_variants.size',
                'product_variants.color',
                'products.name as product_name',
            ])
            ->join('products', 'products.id', '=', 'product_variants.product_id')
            ->where('product_variants.active', true)
            ->tap(fn ($q) => \App\Models\ProductDecorationMethod::constrain($q, 'embroidery'))
            ->orderBy('products.name')
            ->orderBy('product_variants.color')
            ->orderBy('product_variants.size')
            ->chunk(1000, function ($rows) use ($handle, &$count) {
                foreach ($rows as $row) {
                    fputcsv($handle, [
                        $row->product_name,
                        $row->size,
                        $row->color,
                        $row->variant_id,
                    ]);
                    $count++;
                }
            });

        fclose($handle);

        $this->info("Exported {$count} variants to: {$output}");
        return self::SUCCESS;
    }
}
