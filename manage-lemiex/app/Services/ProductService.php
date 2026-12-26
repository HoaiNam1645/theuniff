<?php

namespace App\Services;

use App\Enums\ProductCategoryType;
use App\Enums\UserRole;
use App\Models\Tier;
use App\Models\Product;
use App\Models\ProductSellerAccess;
use App\Models\ProductVariant;
use App\Models\ProductPriceVariant;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class ProductService
{
    /**
     * Create a new product with variants and prices
     */
    public function createProduct(array $data): Product
    {
        return DB::transaction(function () use ($data) {
            // Create the product
            $product = Product::create([
                'name' => $data['name'],
                'style' => $data['style'] ?? null,
                'status' => $data['status'] ?? true,
                'zero_stock_variants_active' => $data['zero_stock_variants_active'] ?? true,
                'category_type' => $data['category_type'] ?? 'embroidery',
                'mockup' => $data['mockup'] ?? null,
                'brand' => $data['brand'] ?? null,
                'warehouse_name' => $data['warehouse_name'] ?? null,
            ]);

            $this->syncDecorationMethods($product, $data['decoration_methods'] ?? null);
            $this->grantDefaultSellerAccess($product);

            Log::info('Product created', [
                'product_id' => $product->id,
                'name' => $product->name
            ]);

            // Create variants if provided
            if (isset($data['variants']) && is_array($data['variants'])) {
                foreach ($data['variants'] as $variantData) {
                    $this->createVariant($product, $variantData);
                }
            }

            // Load relationships for response
            $product->load(['variants.priceVariants']);

            return $product;
        });
    }

    private function grantDefaultSellerAccess(Product $product): void
    {
        $sellerIds = User::whereIn('role_id', UserRole::sellerRoleIds())
            ->pluck('id');

        if ($sellerIds->isEmpty()) {
            return;
        }

        $now = now();
        $rows = $sellerIds->map(fn ($sellerId) => [
            'product_id' => $product->id,
            'seller_id' => $sellerId,
            'can_view_stock' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();

        ProductSellerAccess::insert($rows);
    }

    /**
     * Decoration capabilities declared on a CSV row.
     *
     * Accepts either the dedicated `decoration_methods` column or the legacy
     * `category_type`, both comma-separated so one row can say "embroidery,print".
     * Always returns at least one valid method — a product with none would be
     * filtered out of every catalog listing.
     *
     * @return string[]
     */
    private function parseDecorationMethods(array $row): array
    {
        $raw = $row['decoration_methods'] ?? $row['category_type'] ?? '';

        $methods = collect(explode(',', (string) $raw))
            ->map(fn($m) => strtolower(trim($m)))
            ->filter(fn($m) => in_array($m, ProductCategoryType::all(), true))
            ->unique()
            ->values()
            ->all();

        return $methods ?: [ProductCategoryType::EMBROIDERY];
    }

    /**
     * Replace a product's capability labels.
     *
     * Passing null keeps the labels implied by category_type, so callers that never
     * learned about labels (CSV import, older API clients) still produce a coherent
     * product. Existing labels are diffed rather than wiped and re-inserted, so a
     * product keeps its rows — and its ids — when nothing actually changed.
     *
     * @param  string[]|null  $methods
     */
    public function syncDecorationMethods(Product $product, ?array $methods): void
    {
        $wanted = collect($methods ?? [$product->category_type])
            ->filter(fn($m) => in_array($m, ProductCategoryType::all(), true))
            ->unique()
            ->values();

        // A product with no label at all would vanish from every catalog listing.
        if ($wanted->isEmpty()) {
            $wanted = collect([ProductCategoryType::EMBROIDERY]);
        }

        $current = $product->decorationMethods()->pluck('method');

        $product->decorationMethods()->whereNotIn('method', $wanted->all())->delete();

        foreach ($wanted->diff($current) as $method) {
            $product->decorationMethods()->create(['method' => $method]);
        }

        $product->unsetRelation('decorationMethods');
    }

    /**
     * Create a variant for a product
     */
    public function createVariant(Product $product, array $variantData): ProductVariant
    {
        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'variant_id' => $variantData['variant_id'],
            'sku' => $variantData['sku'] ?? null,
            'style' => $variantData['style'] ?? $product->style,
            'color' => $variantData['color'] ?? null,
            'size' => $variantData['size'] ?? null,
            'stock' => $variantData['stock'] ?? 0,
            'active' => $variantData['active'] ?? true,
            'weight' => $variantData['weight'] ?? null,
            'length' => $variantData['length'] ?? null,
            'width' => $variantData['width'] ?? null,
            'height' => $variantData['height'] ?? null,
            'supplier_price' => $variantData['supplier_price'] ?? null,
            'url_mockup' => $variantData['url_mockup'] ?? null,
        ]);

        Log::info('Variant created', [
            'variant_id' => $variant->variant_id,
            'product_id' => $product->id
        ]);

        // Create price variants if provided
        if (isset($variantData['prices']) && is_array($variantData['prices'])) {
            foreach ($variantData['prices'] as $priceData) {
                $this->createPriceVariant($variant, $priceData);
            }
        }

        return $variant;
    }

    /**
     * Create a price variant
     */
    private function createPriceVariant(ProductVariant $variant, array $priceData): ProductPriceVariant
    {
        $priceVariant = ProductPriceVariant::create([
            'product_variant_id' => $variant->variant_id,
            'tier_id' => $priceData['tier_id'],
            'type' => $priceData['type'],
            'price' => $priceData['price'],
        ]);

        Log::info('Price variant created', [
            'variant_id' => $variant->variant_id,
            'tier_id' => $priceData['tier_id'],
            'type' => $priceData['type']
        ]);

        return $priceVariant;
    }

    /**
     * Get filter options for products
     */
    public function getFilterOptions(): array
    {
        return [
            'brands' => Product::select('brand')
                ->distinct()
                ->whereNotNull('brand')
                ->orderBy('brand')
                ->pluck('brand'),
            'styles' => Product::select('style')
                ->distinct()
                ->whereNotNull('style')
                ->orderBy('style')
                ->pluck('style'),
            'colors' => ProductVariant::select('color')
                ->distinct()
                ->whereNotNull('color')
                ->orderBy('color')
                ->pluck('color'),
            'sizes' => ProductVariant::select('size')
                ->distinct()
                ->whereNotNull('size')
                ->orderByRaw("FIELD(size, 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL')")
                ->pluck('size'),
        ];
    }

    /**
     * Get tiers for pricing
     */
    public function getTiers(): array
    {
        return Tier::query()
            ->orderBy('tier_id')
            ->get(['tier_id', 'name'])
            ->map(fn (Tier $tier) => [
                'id' => $tier->tier_id,
                'name' => $tier->name,
            ])
            ->values()
            ->toArray();
    }

    /**
     * Get price types
     */
    public function getPriceTypes(): array
    {
        return [
            'base_cost',
            'front',
            'back',
            'sleeve_left',
            'sleeve_right',
            'special',
            'seller_shipping',
            'tiktok_shipping',
            'priority_shipping',
            'additional_standard',
            'additional_priority',
            'shipping_cost',
        ];
    }

    /**
     * Update variant tier pricing
     */
    public function updateVariantPricing(string $variantId, array $prices): array
    {
        try {
            DB::beginTransaction();

            // Replace only the channels present in the payload. A client that knows nothing
            // about the print channel (or a stale cached one) must not be able to wipe print
            // pricing just by saving embroidery prices.
            $methods = collect($prices)
                ->map(fn($p) => $p['method'] ?? ProductCategoryType::EMBROIDERY)
                ->unique()
                ->values()
                ->all();

            ProductPriceVariant::where('product_variant_id', $variantId)
                ->whereIn('method', $methods)
                ->delete();

            // Insert new prices
            $createdPrices = [];
            foreach ($prices as $priceData) {
                $price = ProductPriceVariant::create([
                    'product_variant_id' => $variantId,
                    'tier_id' => $priceData['tier_id'],
                    'type' => $priceData['type'],
                    'method' => $priceData['method'] ?? ProductCategoryType::EMBROIDERY,
                    'price' => $priceData['price'],
                ]);
                $createdPrices[] = $price;
            }

            DB::commit();

            Log::info('Variant pricing updated', [
                'variant_id' => $variantId,
                'prices_count' => count($createdPrices)
            ]);

            return [
                'success' => true,
                'data' => [
                    'variant_id' => $variantId,
                    'prices' => $createdPrices
                ]
            ];
        } catch (\Exception $e) {
            DB::rollBack();

            Log::error('Failed to update variant pricing', [
                'variant_id' => $variantId,
                'error' => $e->getMessage()
            ]);

            return [
                'success' => false,
                'message' => 'Failed to update pricing: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Parse and validate CSV file for import
     */
    public function parseCSV(string $filePath): array
    {
        try {
            $handle = fopen($filePath, 'r');
            if (!$handle) {
                return [
                    'success' => false,
                    'error' => 'Cannot open CSV file'
                ];
            }

            $header = fgetcsv($handle);
            if (!$header) {
                fclose($handle);
                return [
                    'success' => false,
                    'error' => 'CSV file is empty or invalid'
                ];
            }

            // Normalize header
            $header = array_map(fn($col) => strtolower(trim($col)), $header);

            $requiredColumns = ['product_name', 'variant_id'];
            $missingColumns = array_diff($requiredColumns, $header);
            if (!empty($missingColumns)) {
                fclose($handle);
                return [
                    'success' => false,
                    'error' => 'Missing required columns: ' . implode(', ', $missingColumns)
                ];
            }

            $rows = [];
            $lineNumber = 1;
            $errors = [];

            while (($row = fgetcsv($handle)) !== false) {
                $lineNumber++;
                if (empty(array_filter($row))) continue;

                $data = [];
                foreach ($header as $index => $column) {
                    $data[$column] = isset($row[$index]) ? trim($row[$index]) : '';
                }

                $rowErrors = $this->validateImportRow($data, $lineNumber);
                if (!empty($rowErrors)) {
                    $errors = array_merge($errors, $rowErrors);
                    continue;
                }

                $rows[] = $data;
            }

            fclose($handle);

            return [
                'success' => true,
                'data' => [
                    'rows' => $rows,
                    'errors' => $errors,
                    'total_rows' => count($rows),
                    'header' => $header
                ]
            ];
        } catch (\Exception $e) {
            Log::error('Failed to parse CSV', ['error' => $e->getMessage()]);
            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Validate a single import row
     */
    private function validateImportRow(array $data, int $lineNumber): array
    {
        $errors = [];

        if (empty($data['product_name'])) {
            $errors[] = "Line {$lineNumber}: product_name is required";
        }

        if (empty($data['variant_id'])) {
            $errors[] = "Line {$lineNumber}: variant_id is required";
        }

        $numericFields = ['stock', 'weight', 'length', 'width', 'height', 'supplier_price'];
        foreach ($numericFields as $field) {
            if (isset($data[$field]) && $data[$field] !== '' && !is_numeric($data[$field])) {
                $errors[] = "Line {$lineNumber}: {$field} must be numeric";
            }
        }

        return $errors;
    }

    /**
     * Import products from parsed CSV data, processing in chunks to avoid large transactions.
     */
    public function importProducts(array $rows): array
    {
        try {
            $results = [
                'products_created' => 0,
                'products_updated' => 0,
                'variants_created' => 0,
                'prices_created' => 0,
            ];

            $groupedProducts = $this->groupRowsByProduct($rows);
            $chunks = array_chunk($groupedProducts, 50, true);

            foreach ($chunks as $chunk) {
                DB::transaction(function () use ($chunk, &$results) {
                    foreach ($chunk as $productData) {
                        $result = $this->processImportProduct($productData);
                        $results['products_created'] += $result['product_created'] ? 1 : 0;
                        $results['products_updated'] += $result['product_updated'] ? 1 : 0;
                        $results['variants_created'] += $result['variants_created'];
                        $results['prices_created'] += $result['prices_created'];
                    }
                });
            }

            Log::info('Product import completed', $results);

            return [
                'success' => true,
                'data' => $results
            ];
        } catch (\Exception $e) {
            Log::error('Product import failed', ['error' => $e->getMessage()]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Group CSV rows by product
     */
    private function groupRowsByProduct(array $rows): array
    {
        $grouped = [];

        foreach ($rows as $row) {
            $productKey = md5(
                ($row['product_name'] ?? '') . '|' .
                    ($row['product_style'] ?? '') . '|' .
                    ($row['product_brand'] ?? '')
            );

            if (!isset($grouped[$productKey])) {
                $grouped[$productKey] = [
                    'product_info' => [
                        'name' => $row['product_name'],
                        'style' => $row['product_style'] ?? null,
                        'brand' => $row['product_brand'] ?? null,
                        // A product can be decorated more than one way; the CSV carries the
                        // list comma-separated ("embroidery,print"). category_type keeps the
                        // first one so the legacy column stays coherent.
                        'category_type' => $this->parseDecorationMethods($row)[0],
                        'decoration_methods' => $this->parseDecorationMethods($row),
                        'warehouse_name' => $row['warehouse_name'] ?? null,
                        'mockup' => $row['mockup_url'] ?? null,
                        'status' => isset($row['product_status']) ? (bool)$row['product_status'] : true,
                    ],
                    'variants' => []
                ];
            }

            $grouped[$productKey]['variants'][] = $row;
        }

        return $grouped;
    }

    /**
     * Process a single product with its variants for import
     */
    private function processImportProduct(array $productData): array
    {
        $result = [
            'product_created' => false,
            'product_updated' => false,
            'variants_created' => 0,
            'prices_created' => 0,
        ];

        $product = Product::where('name', $productData['product_info']['name'])
            ->where('style', $productData['product_info']['style'])
            ->where('brand', $productData['product_info']['brand'])
            ->first();

        $methods = $productData['product_info']['decoration_methods'] ?? null;
        unset($productData['product_info']['decoration_methods']); // not a products column

        if (!$product) {
            $product = Product::create($productData['product_info']);
            $result['product_created'] = true;
        } else {
            $product->update($productData['product_info']);
            $result['product_updated'] = true;
        }

        // Without capability labels the product is filtered out of EVERY catalog listing,
        // so this must run for imports too — null falls back to category_type.
        $this->syncDecorationMethods($product, $methods);

        foreach ($productData['variants'] as $variantRow) {
            $variantResult = $this->createImportVariant($product, $variantRow);
            $result['variants_created'] += $variantResult['variant_created'] ? 1 : 0;
            $result['prices_created'] += $variantResult['prices_created'];
        }

        return $result;
    }

    /**
     * Create a variant from CSV row
     */
    private function createImportVariant(Product $product, array $row): array
    {
        $result = ['variant_created' => false, 'prices_created' => 0];

        $variant = ProductVariant::where('variant_id', $row['variant_id'])->first();

        $stockFromCsv = isset($row['stock']) && $row['stock'] !== '' ? (int)$row['stock'] : 0;

        $variantData = [
            'product_id' => $product->id,
            'variant_id' => $row['variant_id'],
            'sku' => $row['sku'] ?? null,
            'style' => $row['variant_style'] ?? $row['product_style'] ?? $product->style,
            'color' => $row['color'] ?? null,
            'size' => $row['size'] ?? null,
            'active' => isset($row['active']) ? (bool)$row['active'] : true,
            'weight' => isset($row['weight']) && $row['weight'] !== '' ? (int)$row['weight'] : null,
            'length' => isset($row['length']) && $row['length'] !== '' ? (int)$row['length'] : null,
            'width' => isset($row['width']) && $row['width'] !== '' ? (int)$row['width'] : null,
            'height' => isset($row['height']) && $row['height'] !== '' ? (int)$row['height'] : null,
            'supplier_price' => isset($row['supplier_price']) && $row['supplier_price'] !== '' ? (float)$row['supplier_price'] : null,
        ];

        if (!$variant) {
            // For newly created variants, initialize stock from CSV.
            $variantData['stock'] = $stockFromCsv;
            $variant = ProductVariant::create($variantData);
            $result['variant_created'] = true;
        } else {
            // For existing variants, keep current stock unchanged during CSV import.
            $variant->update($variantData);
        }

        $result['prices_created'] = $this->createImportPriceVariants($variant, $row);

        return $result;
    }

    /**
     * Create price variants from CSV row using bulk upsert.
     */
    private function createImportPriceVariants(ProductVariant $variant, array $row): int
    {
        $tiers = array_column($this->getTiers(), 'id');
        $priceTypes = $this->getPriceTypes();
        $now = now();

        // Kenh cua bo gia tren dong nay. File cu khong co cot `method` thi coi
        // la gia theu — nho vay CSV xuat truoc day van nhap lai duoc.
        $kenh = strtolower(trim($row['method'] ?? ''));
        if (!in_array($kenh, ['embroidery', 'print'], true)) {
            $kenh = 'embroidery';
        }

        $upsertRows = [];
        foreach ($tiers as $tierId) {
            foreach ($priceTypes as $priceType) {
                $columnName = "tier_{$tierId}_{$priceType}";
                if (isset($row[$columnName]) && $row[$columnName] !== '' && is_numeric($row[$columnName])) {
                    $upsertRows[] = [
                        'product_variant_id' => $variant->variant_id,
                        'tier_id' => $tierId,
                        'type' => $priceType,
                        'method' => $kenh,
                        'price' => (float)$row[$columnName],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
            }
        }

        if (empty($upsertRows)) {
            return 0;
        }

        // Khoa phai khop dung rang buoc duy nhat cua bang
        // (ppv_variant_tier_type_method_unique). Thieu `method` thi upsert
        // khong nhan ra dong da co, sinh ban ghi trung hoac loi rang buoc.
        DB::table('product_price_variants')->upsert(
            $upsertRows,
            ['product_variant_id', 'tier_id', 'type', 'method'],
            ['price', 'updated_at']
        );

        return count($upsertRows);
    }

    /**
     * Preview import without actually importing
     */
    public function previewImport(array $rows): array
    {
        try {
            $grouped = $this->groupRowsByProduct($rows);

            $preview = [
                'total_products' => count($grouped),
                'total_variants' => count($rows),
                'new_products' => 0,
                'existing_products' => 0,
                'products' => []
            ];

            foreach ($grouped as $productData) {
                $existingProduct = Product::where('name', $productData['product_info']['name'])
                    ->where('style', $productData['product_info']['style'])
                    ->where('brand', $productData['product_info']['brand'])
                    ->first();

                $isNew = !$existingProduct;
                $preview[$isNew ? 'new_products' : 'existing_products']++;

                $preview['products'][] = [
                    'name' => $productData['product_info']['name'],
                    'style' => $productData['product_info']['style'],
                    'brand' => $productData['product_info']['brand'],
                    'is_new' => $isNew,
                    'variants_count' => count($productData['variants']),
                    'variants' => array_map(fn($v) => [
                        'variant_id' => $v['variant_id'],
                        'color' => $v['color'] ?? null,
                        'size' => $v['size'] ?? null,
                        'stock' => $v['stock'] ?? 0,
                    ], array_slice($productData['variants'], 0, 5))
                ];
            }

            return [
                'success' => true,
                'data' => $preview
            ];
        } catch (\Exception $e) {
            Log::error('Failed to preview import', ['error' => $e->getMessage()]);
            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Generate CSV template content
     */
    public function generateCSVTemplate(): string
    {
        $tierIds = array_column($this->getTiers(), 'id');
        $headers = [
            'product_name',
            'product_style',
            'product_brand',
            // `category_type` da bo khoi CSV: no la cach CU de noi in hay theu,
            // nay `decoration_methods` thay the va con dien ta duoc san pham
            // hai nhan. Cot DB van duoc he thong tu dien tu nhan dau tien.
            // Import VAN doc `category_type` neu file cu co — xem
            // parseDecorationMethods().
            'decoration_methods',
            // Kenh cua BO GIA tren dong nay. San pham hai nhan xuat ra HAI dong
            // cung variant_id: mot dong gia theu, mot dong gia in.
            'method',
            'warehouse_name',
            'mockup_url',
            'product_status',
            'variant_id',
            'variant_style',
            'sku',
            'color',
            'size',
            'stock',
            'active',
            'weight',
            'length',
            'width',
            'height',
            'supplier_price',
        ];

        // Add price columns for all tiers and all types
        $priceTypes = $this->getPriceTypes();
        foreach ($tierIds as $tierId) {
            foreach ($priceTypes as $priceType) {
                $headers[] = "tier_{$tierId}_{$priceType}";
            }
        }

        // Dong mau dung theo TEN COT, roi map ve dung thu tu header.
        //
        // Truoc day ba dong mau la mang cam cung theo vi tri, va chi co gia cho
        // 4 tier trong khi header co 15 — nen dong mau lech han so cot voi
        // header, mo bang tinh len la vo. Cach nay khong the lech: thieu cot
        // nao thi tu dong de trong.
        $mauChung = [
            'product_name'   => 'Unisex Heavy Cotton Tee',
            'product_style'  => 'T-Shirt',
            'product_brand'  => 'Gildan',
            // Hai nhan = san pham lam duoc ca in lan theu
            'decoration_methods' => 'embroidery,print',
            'warehouse_name' => 'Main Warehouse',
            'mockup_url'     => 'https://example.com/mockup.jpg',
            'product_status' => '1',
            'variant_style'  => 'T-Shirt',
            'active'         => '1',
            'weight'         => '150',
            'supplier_price' => '3.50',
        ];

        // Gia mau cho tier 0 (cac tier khac de trong — nguoi dung tu dien)
        $giaMau = [
            'base_cost' => '5.00',  'front' => '2.50', 'back' => '2.00',
            'sleeve_left' => '1.50', 'sleeve_right' => '1.50', 'special' => '3.00',
            'seller_shipping' => '4.99', 'tiktok_shipping' => '0.00',
            'priority_shipping' => '2.00', 'additional_standard' => '1.00',
            'additional_priority' => '0.50', 'shipping_cost' => '5.99',
        ];

        $tier0 = $tierIds[0] ?? 0;

        // San pham hai nhan => HAI dong cung variant_id, moi dong mot kenh gia.
        $mauDong = [
            ['variant_id' => 'G5000-BLK-S', 'sku' => 'SKU-001', 'color' => 'Black', 'size' => 'S',  'stock' => '100', 'method' => 'embroidery'],
            ['variant_id' => 'G5000-BLK-S', 'sku' => 'SKU-001', 'color' => 'Black', 'size' => 'S',  'stock' => '100', 'method' => 'print'],
            ['variant_id' => 'G5000-WHT-M', 'sku' => 'SKU-002', 'color' => 'White', 'size' => 'M',  'stock' => '80',  'method' => 'embroidery'],
        ];

        $sampleRows = [];
        foreach ($mauDong as $rieng) {
            $theoTen = array_merge($mauChung, $rieng);
            foreach ($giaMau as $loai => $gia) {
                $theoTen["tier_{$tier0}_{$loai}"] = $gia;
            }
            // Map ve dung thu tu header; cot nao khong co thi de trong
            $sampleRows[] = array_map(fn ($cot) => $theoTen[$cot] ?? '', $headers);
        }

        $output = fopen('php://temp', 'r+');
        fputcsv($output, $headers);
        foreach ($sampleRows as $row) {
            fputcsv($output, $row);
        }
        rewind($output);
        $csv = stream_get_contents($output);
        fclose($output);

        return $csv;
    }

    /**
     * Export current products and variant pricing in the same CSV format as import
     */
    public function generateCurrentDataExportCSV(): string
    {
        $tierIds = array_column($this->getTiers(), 'id');
        $priceTypes = $this->getPriceTypes();

        $headers = [
            'product_name',
            'product_style',
            'product_brand',
            // `category_type` da bo khoi CSV: no la cach CU de noi in hay theu,
            // nay `decoration_methods` thay the va con dien ta duoc san pham
            // hai nhan. Cot DB van duoc he thong tu dien tu nhan dau tien.
            // Import VAN doc `category_type` neu file cu co — xem
            // parseDecorationMethods().
            'decoration_methods',
            // Kenh cua BO GIA tren dong nay. San pham hai nhan xuat ra HAI dong
            // cung variant_id: mot dong gia theu, mot dong gia in.
            'method',
            'warehouse_name',
            'mockup_url',
            'product_status',
            'variant_id',
            'variant_style',
            'sku',
            'color',
            'size',
            'stock',
            'active',
            'weight',
            'length',
            'width',
            'height',
            'supplier_price',
        ];

        foreach ($tierIds as $tierId) {
            foreach ($priceTypes as $priceType) {
                $headers[] = "tier_{$tierId}_{$priceType}";
            }
        }

        $variants = ProductVariant::query()
            ->with(['product.decorationMethods', 'priceVariants'])
            ->orderBy('product_id')
            ->orderBy('variant_id')
            ->get();

        $output = fopen('php://temp', 'r+');
        fputcsv($output, $headers);

        foreach ($variants as $variant) {
            $product = $variant->product;
            if (!$product) {
                continue;
            }

            // Gia khoa theo (variant, tier, type, METHOD). Neu gop het vao mot
            // dong thi san pham hai nhan se mat mot bo gia — key trung nhau,
            // bo sau de len bo truoc.
            //
            // Nhan doi so cot theo kenh se thanh 360 cot, khong ai mo noi bang
            // tinh do. Nen moi kenh mot DONG, so cot giu nguyen.
            $cacKenh = $product->decorationMethods->pluck('method')->all();
            if (empty($cacKenh)) {
                $cacKenh = [$product->category_type ?: 'embroidery'];
            }

            foreach ($cacKenh as $kenh) {
            $row = [
                $product->name,
                $product->style,
                $product->brand,
                $product->decorationMethods->pluck('method')->implode(','),
                $kenh,
                $product->warehouse_name,
                $product->mockup,
                $product->status ? '1' : '0',
                $variant->variant_id,
                $variant->style,
                $variant->sku,
                $variant->color,
                $variant->size,
                $variant->stock,
                $variant->active ? '1' : '0',
                $variant->weight,
                $variant->length,
                $variant->width,
                $variant->height,
                $variant->supplier_price,
            ];

            $priceMap = $variant->priceVariants
                ->filter(fn (ProductPriceVariant $price) => ($price->method ?: 'embroidery') === $kenh)
                ->mapWithKeys(fn (ProductPriceVariant $price) => [
                    "{$price->tier_id}_{$price->type}" => $price->price,
                ]);

            foreach ($tierIds as $tierId) {
                foreach ($priceTypes as $priceType) {
                    $row[] = $priceMap->get("{$tierId}_{$priceType}", '');
                }
            }

            fputcsv($output, $row);
            }
        }

        rewind($output);
        $csv = stream_get_contents($output);
        fclose($output);

        return $csv;
    }
}
