<?php

namespace Tests\Unit;

use App\Http\Requests\CreateOrderSellerShopRequest;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

class CreateOrderSellerShopMockupTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('embroidery_fee', function (Blueprint $table) {
            $table->id();
            $table->string('embroidery_type')->nullable();
        });
        Schema::create('print_size', function (Blueprint $table) {
            $table->id();
            $table->string('size')->nullable();
        });
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('print_size');
        Schema::dropIfExists('embroidery_fee');
        parent::tearDown();
    }

    private function loi(array $item): array
    {
        $req = CreateOrderSellerShopRequest::create('/', 'POST', ['line_items' => [$item]]);
        $v = Validator::make($req->all(), []);
        $req->withValidator($v);
        $v->passes();
        return $v->errors()->toArray();
    }

    public function test_missing_mockup_is_rejected(): void
    {
        $this->assertArrayHasKey('line_items.0.mockup', $this->loi(['print_files' => [['key' => 'front']]]));
    }

    public function test_any_mockup_side_is_enough(): void
    {
        foreach (['mockup', 'mockup_back', 'mockup_sleeve_left', 'mockup_sleeve_right'] as $k) {
            $this->assertArrayNotHasKey('line_items.0.mockup', $this->loi([$k => 'https://x.test/a.png']), $k);
        }
    }
}
