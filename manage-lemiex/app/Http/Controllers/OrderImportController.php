<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\StreamedResponse;

class OrderImportController extends Controller
{
    /** Print-file sides supported by the flat CSV template. */
    private const SIDES = ['front', 'back', 'sleeve_left', 'sleeve_right'];

    /** How many orders to send to /orders/create at once (no rate limit). */
    private const BATCH_SIZE = 5;

    /**
     * Internal field key => human-friendly header label. The template shows the labels; the
     * parser maps them back to keys (case/space/underscore-insensitive, so the raw key works too).
     */
    private const COLUMN_LABELS = [
        'api_key' => 'Api Key',
        'order_type' => 'Order Type',
        'ref_id' => 'Ref ID',
        'seller_ref' => 'Seller Ref',
        'order_status' => 'Order Status',
        'shipping_method' => 'Shipping Method',
        'shipping_service' => 'Shipping Service',
        'shipping_label' => 'Shipping Label',
        'fulfillment_priority' => 'Fulfillment Priority',
        'note' => 'Note',
        'addr_name' => 'Address Name',
        'addr_phone' => 'Address Phone',
        'addr_street1' => 'Address Street 1',
        'addr_street2' => 'Address Street 2',
        'addr_city' => 'Address City',
        'addr_state' => 'Address State',
        'addr_zip' => 'Address Zip',
        'addr_country' => 'Address Country',
        'variant_id' => 'Variant ID',
        'external_item_id' => 'External Item ID',
        'item_note' => 'Item Note',
        'product_name' => 'Product Name',
        'quantity' => 'Quantity',
        'mockup' => 'Mockup',
        'mockup_back' => 'Mockup Back',
    ];

    private const SIDE_LABELS = [
        'front' => 'Front', 'back' => 'Back', 'sleeve_left' => 'Sleeve Left', 'sleeve_right' => 'Sleeve Right',
    ];

    private const SIDE_FIELD_LABELS = [
        'url' => 'DST URL', 'url_pes' => 'PES URL', 'url_emb' => 'EMB URL', 'embroidery_type' => 'Embroidery Type',
        'is_no_design' => 'No Design', // TRUE/1/yes => tính phí no-design cho mặt này
        'size' => 'Print Size', // vd "7x7 in" => tính giá print size theo tier
    ];

    /**
     * Full ordered column list as [['key' => ..., 'label' => ...], ...].
     */
    private function columns(): array
    {
        $cols = [];
        foreach (self::COLUMN_LABELS as $key => $label) {
            $cols[] = ['key' => $key, 'label' => $label];
        }
        foreach (self::SIDES as $side) {
            foreach (self::SIDE_FIELD_LABELS as $field => $fieldLabel) {
                $suffix = $field === 'url' ? '_url' : "_{$field}";
                $cols[] = [
                    'key' => "{$side}{$suffix}",
                    'label' => self::SIDE_LABELS[$side] . ' ' . $fieldLabel,
                ];
            }
        }
        return $cols;
    }

    /** Normalize a header for matching: lowercase, strip everything but a-z0-9. */
    private function normHeader(string $h): string
    {
        return preg_replace('/[^a-z0-9]/', '', strtolower($h));
    }

    /**
     * Download the flat CSV template (header + one example row per order type).
     */
    public function template(Request $request): StreamedResponse
    {
        $cols = $this->columns();
        $labels = array_map(fn($c) => $c['label'], $cols);

        // Example: 1 label_ship order with 2 items, then 1 seller_ship order with 1 item.
        $rows = [
            $this->exampleRow($cols, [
                'api_key' => 'shpat_xxx', 'order_type' => 'label_ship', 'ref_id' => 'ORDER-1',
                'order_status' => 'new_order', 'shipping_method' => 'standard', 'shipping_service' => 'USPS',
                'shipping_label' => 'https://example.com/label.pdf', 'fulfillment_priority' => 'normal',
                'variant_id' => 'VARIANT-001', 'external_item_id' => 'A01', 'product_name' => 'Tee', 'quantity' => '2',
                'front_url_pes' => 'https://example.com/front.pes', 'back_url_pes' => 'https://example.com/back.pes',
                'front_is_no_design' => 'true', // mặt front tính phí no-design (back để trống = không)
                'front_size' => '7x7 in', // print size mặt front (phải khớp size đã cấu hình ở tier)
            ]),
            $this->exampleRow($cols, [
                'ref_id' => 'ORDER-1', // same ref_id => 2nd item of the same order (order fields blank)
                'variant_id' => 'VARIANT-002', 'external_item_id' => 'A02', 'product_name' => 'Tee', 'quantity' => '1',
                'front_url_pes' => 'https://example.com/front2.pes',
            ]),
            $this->exampleRow($cols, [
                'api_key' => 'shpat_xxx', 'order_type' => 'seller_ship', 'ref_id' => 'ORDER-2',
                'order_status' => 'new_order', 'shipping_method' => 'standard', 'shipping_service' => 'USPS',
                'fulfillment_priority' => 'normal',
                'addr_name' => 'John Doe', 'addr_phone' => '1234567890', 'addr_street1' => '123 Main St',
                'addr_city' => 'New York', 'addr_state' => 'NY', 'addr_zip' => '10001', 'addr_country' => 'US',
                'variant_id' => 'VARIANT-003', 'external_item_id' => 'B01', 'product_name' => 'Hoodie', 'quantity' => '1',
                'front_url_pes' => 'https://example.com/front.pes', 'front_embroidery_type' => 'standard',
            ]),
        ];

        $filename = 'order_import_template.csv';
        return response()->streamDownload(function () use ($labels, $rows) {
            $out = fopen('php://output', 'w');
            fputs($out, "\xEF\xBB\xBF"); // UTF-8 BOM for Excel
            fputcsv($out, $labels);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    /**
     * Parse an uploaded CSV, group rows into orders by ref_id, then create each order by
     * calling the EXISTING /orders/create endpoint concurrently (batches of 5). The order
     * creation logic itself is untouched. Failed orders are skipped and reported.
     */
    public function import(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:csv,txt,tsv',
        ]);

        try {
            $rows = $this->parseCsv($request->file('file')->getRealPath());
            if (empty($rows)) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => 'CSV is empty or has no data rows',
                ], HttpCode::BAD_REQUEST);
            }

            $orders = $this->groupRowsToOrders($rows);
            $results = $this->createOrdersConcurrently(array_values($orders));

            $created = collect($results)->where('success', true)->count();
            $failed = count($results) - $created;

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => "Imported: {$created} created, {$failed} failed",
                'data' => [
                    'total' => count($results),
                    'created' => $created,
                    'failed' => $failed,
                    'results' => $results,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Order CSV import failed', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Import failed',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Step 1 of the progress-based flow: parse + group the CSV and return the order payloads
     * WITHOUT creating anything. The frontend then submits them in small batches (see batch())
     * so it can render a real progress bar.
     */
    public function parse(Request $request): JsonResponse
    {
        $request->validate(['file' => 'required|file|mimes:csv,txt,tsv']);

        try {
            $rows = $this->parseCsv($request->file('file')->getRealPath());
            if (empty($rows)) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => 'CSV is empty or has no data rows',
                ], HttpCode::BAD_REQUEST);
            }

            $orders = array_values($this->groupRowsToOrders($rows));

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Parsed',
                'data' => ['total' => count($orders), 'orders' => $orders],
            ]);
        } catch (\Exception $e) {
            Log::error('Order CSV parse failed', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Parse failed',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Step 2: create one batch of order payloads (already built by parse()) concurrently and
     * return per-order results. The frontend calls this repeatedly, advancing its progress bar.
     */
    public function batch(Request $request): JsonResponse
    {
        $request->validate([
            'orders' => 'required|array|min:1',
            'orders.*' => 'array',
        ]);

        try {
            $results = $this->createOrdersConcurrently($request->input('orders'));

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Batch processed',
                'data' => ['results' => $results],
            ]);
        } catch (\Exception $e) {
            Log::error('Order CSV batch failed', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Batch failed',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Parse a CSV file into an array of associative rows keyed by the header names.
     */
    private function parseCsv(string $path): array
    {
        $rows = [];
        if (($handle = fopen($path, 'r')) === false) {
            return $rows;
        }

        // Build a normalized header -> internal key lookup (accepts both friendly labels and raw keys).
        $lookup = [];
        foreach ($this->columns() as $col) {
            $lookup[$this->normHeader($col['label'])] = $col['key'];
            $lookup[$this->normHeader($col['key'])] = $col['key'];
        }

        $header = null;
        while (($data = fgetcsv($handle)) !== false) {
            // Strip UTF-8 BOM from the first cell of the header line.
            if ($header === null) {
                if (isset($data[0])) {
                    $data[0] = preg_replace('/^\xEF\xBB\xBF/', '', $data[0]);
                }
                // Map each header cell to its internal key (fallback: normalized header).
                $header = array_map(function ($h) use ($lookup) {
                    $norm = $this->normHeader((string) $h);
                    return $lookup[$norm] ?? $norm;
                }, $data);
                continue;
            }

            // Skip fully-empty lines.
            if (count(array_filter($data, fn($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }

            $row = [];
            foreach ($header as $i => $col) {
                $row[$col] = isset($data[$i]) ? trim((string) $data[$i]) : '';
            }
            $rows[] = $row;
        }
        fclose($handle);

        return $rows;
    }

    /**
     * Group flat rows into order payloads. Rows sharing the same ref_id become one order;
     * order-level fields are taken from the first row of the group, each row is one line_item.
     */
    private function groupRowsToOrders(array $rows): array
    {
        $orders = [];

        foreach ($rows as $row) {
            $refId = $row['ref_id'] ?? '';
            if ($refId === '') {
                continue; // a row without ref_id cannot be grouped
            }

            if (!isset($orders[$refId])) {
                $orderType = $row['order_type'] ?? '';
                $payload = [
                    'api_key' => $row['api_key'] ?? null,
                    'order_type' => $orderType,
                    'ref_id' => $refId,
                    'seller_ref' => $this->nullable($row['seller_ref'] ?? ''),
                    'order_status' => $this->nullable($row['order_status'] ?? '') ?? 'new_order',
                    'shipping_method' => $this->nullable($row['shipping_method'] ?? ''),
                    'shipping_service' => $this->nullable($row['shipping_service'] ?? ''),
                    'shipping_label' => $this->nullable($row['shipping_label'] ?? ''),
                    'fulfillment_priority' => $this->nullable($row['fulfillment_priority'] ?? '') ?? 'normal',
                    'note' => $this->nullable($row['note'] ?? ''),
                    'address' => $orderType === 'seller_ship' ? [
                        'name' => $this->nullable($row['addr_name'] ?? ''),
                        'phone' => $this->nullable($row['addr_phone'] ?? ''),
                        'street1' => $this->nullable($row['addr_street1'] ?? ''),
                        'street2' => $this->nullable($row['addr_street2'] ?? ''),
                        'city' => $this->nullable($row['addr_city'] ?? ''),
                        'state' => $this->nullable($row['addr_state'] ?? ''),
                        'zip' => $this->nullable($row['addr_zip'] ?? ''),
                        'country' => $this->nullable($row['addr_country'] ?? ''),
                    ] : null,
                    'line_items' => [],
                ];
                $orders[$refId] = $payload;
            }

            $orders[$refId]['line_items'][] = $this->buildLineItem($row);
        }

        return $orders;
    }

    private function buildLineItem(array $row): array
    {
        $printFiles = [];
        foreach (self::SIDES as $side) {
            $url = $this->nullable($row["{$side}_url"] ?? '');
            $urlPes = $this->nullable($row["{$side}_url_pes"] ?? '');
            $urlEmb = $this->nullable($row["{$side}_url_emb"] ?? '');
            $embType = $this->nullable($row["{$side}_embroidery_type"] ?? '');
            $isNoDesign = $this->boolish($row["{$side}_is_no_design"] ?? '');
            $size = $this->nullable($row["{$side}_size"] ?? '');

            if ($url || $urlPes || $urlEmb) {
                $printFiles[] = [
                    'key' => $side,
                    'url' => $url,
                    'url_emb' => $urlEmb,
                    'url_pes' => $urlPes,
                    'embroidery_type' => $embType,
                    'is_no_design' => $isNoDesign,
                    'size' => $size,
                ];
            }
        }

        return [
            'variant_id' => $row['variant_id'] ?? null,
            'external_item_id' => $this->nullable($row['external_item_id'] ?? ''),
            'note' => $this->nullable($row['item_note'] ?? ''),
            'product_name' => $this->nullable($row['product_name'] ?? ''),
            'quantity' => (int) ($row['quantity'] ?? 0),
            'mockup' => $this->nullable($row['mockup'] ?? ''),
            'mockup_back' => $this->nullable($row['mockup_back'] ?? ''),
            'print_files' => $printFiles,
        ];
    }

    /**
     * Create the orders by POSTing each payload to the existing /orders/create endpoint,
     * in concurrent batches. Returns one report entry per order.
     */
    private function createOrdersConcurrently(array $orders): array
    {
        $createUrl = rtrim(config('app.url'), '/') . '/api/orders/create';
        $results = [];

        foreach (array_chunk($orders, self::BATCH_SIZE) as $batch) {
            $responses = Http::pool(function ($pool) use ($batch, $createUrl) {
                foreach ($batch as $i => $order) {
                    $pool->as((string) $i)
                        ->acceptJson()
                        ->timeout(60)
                        ->post($createUrl, $order);
                }
            });

            foreach ($batch as $i => $order) {
                $resp = $responses[(string) $i] ?? null;
                $entry = [
                    'ref_id' => $order['ref_id'],
                    'order_type' => $order['order_type'],
                    'items' => count($order['line_items']),
                ];

                if ($resp instanceof \Throwable || $resp === null) {
                    $results[] = $entry + [
                        'success' => false,
                        'code' => 0,
                        'message' => $resp instanceof \Throwable ? $resp->getMessage() : 'No response',
                    ];
                    continue;
                }

                $body = $resp->json() ?? [];
                $results[] = $entry + [
                    'success' => $resp->successful(),
                    'code' => $resp->status(),
                    'order_id' => $body['data']['order_id'] ?? null,
                    'message' => $body['message'] ?? ($resp->successful() ? 'Created' : 'Failed'),
                ];
            }
        }

        return $results;
    }

    private function nullable($value): ?string
    {
        $value = trim((string) $value);
        return $value === '' ? null : $value;
    }

    /** Parse a CSV cell as a boolean flag. Truthy: 1, true, yes, y, x (any case). */
    private function boolish($value): bool
    {
        $value = strtolower(trim((string) $value));
        return in_array($value, ['1', 'true', 'yes', 'y', 'x', '✓'], true);
    }

    private function exampleRow(array $cols, array $values): array
    {
        $row = [];
        foreach ($cols as $col) {
            $row[] = $values[$col['key']] ?? '';
        }
        return $row;
    }
}
