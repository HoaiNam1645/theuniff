<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <title>{{ $receipt->receipt_number }}</title>
    <style>
        @page { margin: 16px 14px; }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            color: #111;
            font-family: DejaVu Sans, sans-serif;
            font-size: 10px;
            line-height: 1.45;
        }
        .brand {
            margin: 2px 0 0;
            text-align: center;
            font-family: "DejaVu Sans", sans-serif;
            font-size: 23px;
            font-weight: 700;
        }
        .title {
            margin: 0 0 12px;
            text-align: center;
            font-family: "DejaVu Sans", sans-serif;
            font-size: 15px;
            font-weight: 700;
        }
        .rule { border-top: 1px dashed #222; margin: 9px 0; }
        .meta, .totals { width: 100%; border-collapse: collapse; }
        .meta td, .totals td { padding: 2px 0; vertical-align: top; }
        .right { text-align: right; }
        .items { width: 100%; border-collapse: collapse; }
        .items th { padding: 4px 0; border-bottom: 1px solid #222; font-size: 9px; text-align: right; }
        .items th:first-child { text-align: left; }
        .item-name { padding-top: 7px; font-weight: 700; }
        .item-detail td { padding: 2px 0 6px; border-bottom: 1px dashed #777; text-align: right; }
        .item-detail td:first-child { text-align: left; }
        .total-row td {
            padding-top: 8px;
            font-family: "DejaVu Sans", sans-serif;
            font-size: 12px;
            font-weight: 700;
        }
        .note { margin-top: 18px; text-align: center; font-size: 9px; font-style: italic; font-weight: 700; }
    </style>
</head>
<body>
    <div class="brand">The Uni</div>
    <div class="title">HÓA ĐƠN BÁN HÀNG</div>

    <table class="meta">
        <tr>
            <td><strong>Số:</strong> {{ $receipt->receipt_number }}</td>
            <td class="right"><strong>Ngày:</strong> {{ $receipt->created_at->format('d-m-Y H:i') }}</td>
        </tr>
    </table>

    <div class="rule"></div>

    <table class="meta">
        <tr><td><strong>Khách hàng:</strong> {{ $receipt->customer_name ?: 'Khách lẻ' }}</td></tr>
        @if ($receipt->customer_phone)
            <tr><td><strong>Điện thoại:</strong> {{ $receipt->customer_phone }}</td></tr>
        @endif
    </table>

    <div class="rule"></div>

    <table class="items">
        <thead>
            <tr>
                <th>SL</th>
                <th>Đơn giá</th>
                <th>Thành tiền</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($receipt->items as $item)
                <tr><td class="item-name" colspan="3">{{ $item->product_name }} - {{ $item->color }} - {{ $item->size }}</td></tr>
                <tr class="item-detail">
                    <td>{{ number_format($item->quantity) }}</td>
                    <td>{{ number_format((float) $item->unit_price, 0, ',', '.') }}</td>
                    <td>{{ number_format((float) $item->line_total, 0, ',', '.') }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <table class="totals">
        <tr class="total-row">
            <td>KHÁCH PHẢI TRẢ</td>
            <td class="right">{{ number_format((float) $receipt->total, 0, ',', '.') }} đ</td>
        </tr>
    </table>

    <div class="note">CẢM ƠN QUÝ KHÁCH!</div>
</body>
</html>
