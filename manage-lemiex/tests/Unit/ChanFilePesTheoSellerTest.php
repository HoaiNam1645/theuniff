<?php

namespace Tests\Unit;

use App\Http\Requests\CreateOrderLabelShipRequest;
use App\Http\Requests\CreateOrderSellerShopRequest;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

/** Legacy flow accepts PES; the global EMB flow rejects PES/DST for every seller. */
class ChanFilePesTheoSellerTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Cac test cu viet cho luong PES; luong EMB co test rieng ben duoi.
        config(['embconv.enabled' => false]);
        Schema::dropIfExists('stores');
        Schema::dropIfExists('embroidery_fee');
        Schema::dropIfExists('print_size');
        Schema::create('stores', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('user_id');
            $t->string('api_key');
            $t->timestamps();
        });
        DB::table('stores')->insert([
            ['user_id' => 42, 'api_key' => 'key-simplehub'],
            ['user_id' => 7, 'api_key' => 'key-khac'],
        ]);
        Schema::create('embroidery_fee', function (Blueprint $t) {
            $t->id();
            $t->string('embroidery_type');
        });
        Schema::create('print_size', function (Blueprint $t) {
            $t->id();
            $t->string('size');
        });
    }

    private function loiPes(string $requestClass, string $apiKey, array $file, string $loi = 'Không nhận file pes'): array
    {
        $req = $requestClass::create('/', 'POST', [
            'api_key' => $apiKey,
            'line_items' => [['mockup' => 'https://x.test/m.png', 'print_files' => [array_merge(['key' => 'front'], $file)]]],
        ]);
        $v = Validator::make($req->all(), []);
        $req->withValidator($v);
        $v->passes();

        return array_values(array_filter(
            $v->errors()->all(),
            fn ($m) => $m === $loi
        ));
    }

    public function test_luong_cu_moi_seller_van_gui_pes_duoc(): void
    {
        foreach ([CreateOrderSellerShopRequest::class, CreateOrderLabelShipRequest::class] as $cls) {
            $this->assertEmpty($this->loiPes($cls, 'key-khac', ['url_pes' => 'https://x.test/a.pes']), $cls);
            $this->assertEmpty($this->loiPes($cls, 'key-simplehub', ['url_pes' => 'https://x.test/a.pes']), $cls);
        }
    }

    // ---- Luong EMB (EMBCONV_ENABLED=true): moi seller chi duoc gui EMB ----

    private const LOI_EMB = 'Hệ thống chỉ nhận file EMB (url_emb). Không gửi file PES/DST.';

    public function test_luong_emb_moi_seller_gui_pes_dst_deu_bi_chan(): void
    {
        config(['embconv.enabled' => true]);
        foreach ([CreateOrderSellerShopRequest::class, CreateOrderLabelShipRequest::class] as $cls) {
            foreach (['key-khac', 'key-simplehub', ''] as $key) {
                $this->assertNotEmpty($this->loiPes($cls, $key, ['url_pes' => 'https://x.test/a.pes'], self::LOI_EMB), "$cls $key url_pes");
                $this->assertNotEmpty($this->loiPes($cls, $key, ['url_dst' => 'https://x.test/a.dst'], self::LOI_EMB), "$cls $key url_dst");
                $this->assertNotEmpty($this->loiPes($cls, $key, ['url_emb' => 'https://x.test/A.DST?x=1'], self::LOI_EMB), "$cls $key .dst trong url_emb");
                $this->assertNotEmpty($this->loiPes($cls, $key, ['url' => 'https://x.test/a.pes'], self::LOI_EMB), "$cls $key .pes trong url");
            }
        }
    }

    public function test_luong_emb_gui_emb_hoac_url_pes_rong_thi_qua(): void
    {
        config(['embconv.enabled' => true]);
        foreach ([CreateOrderSellerShopRequest::class, CreateOrderLabelShipRequest::class] as $cls) {
            $this->assertEmpty($this->loiPes($cls, 'key-khac', ['url_emb' => 'https://x.test/a.emb'], self::LOI_EMB), $cls);
            // Giao dien cu van gui url_pes/url_dst rong — khong duoc bao loi.
            $this->assertEmpty($this->loiPes($cls, 'key-khac', ['url_emb' => 'https://x.test/a.emb', 'url_pes' => '', 'url_dst' => null], self::LOI_EMB), $cls);
        }
    }
}
