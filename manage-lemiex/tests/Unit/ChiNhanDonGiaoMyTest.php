<?php

namespace Tests\Unit;

use App\Http\Requests\CreateOrderNoDesignRequest;
use App\Http\Requests\CreateOrderSellerShopRequest;
use App\Http\Requests\CreateOrderTumblerSellerShipRequest;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

class ChiNhanDonGiaoMyTest extends TestCase
{
    private function loiQuocGia(string $class, ?string $country): array
    {
        $req = $class::create('/', 'POST', ['address' => ['country' => $country]]);
        $v = Validator::make([], []);
        (function ($v) { $this->chanDonNgoaiMy($v); })->call($req, $v);

        return $v->errors()->get('address.country');
    }

    public function test_chan_don_ngoai_my_o_ca_3_luong(): void
    {
        foreach ([CreateOrderSellerShopRequest::class, CreateOrderNoDesignRequest::class, CreateOrderTumblerSellerShipRequest::class] as $c) {
            $this->assertSame(['Chỉ nhận đơn giao tại Mỹ (country phải là US)'], $this->loiQuocGia($c, 'PT'), $c);
            $this->assertSame(['Chỉ nhận đơn giao tại Mỹ (country phải là US)'], $this->loiQuocGia($c, 'CA'), $c);
            $this->assertSame([], $this->loiQuocGia($c, 'US'), $c);
            $this->assertSame([], $this->loiQuocGia($c, ' us '), $c);
            $this->assertSame([], $this->loiQuocGia($c, null), $c);
        }
    }
}
