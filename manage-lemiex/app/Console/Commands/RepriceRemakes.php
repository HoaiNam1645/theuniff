<?php

namespace App\Console\Commands;

use App\Models\OrderItemRemake;
use App\Models\ProductVariant;
use App\Models\RemakePrice;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Tinh lai gia cac remake theo bang remake_prices (product + size cua ao da
 * dung hong). Remake co size chua khai gia thi giu nguyen.
 */
class RepriceRemakes extends Command
{
    protected $signature = 'remakes:reprice {--dry-run : Chi in, khong ghi}';

    protected $description = 'Tinh lai gia remake theo bang gia remake moi';

    public function handle(): int
    {
        $doi = 0;
        $boQua = 0;
        $tongCu = 0.0;
        $tongMoi = 0.0;
        $dong = [];

        DB::transaction(function () use (&$doi, &$boQua, &$tongCu, &$tongMoi, &$dong) {
            foreach (OrderItemRemake::orderBy('id')->lockForUpdate()->get() as $remake) {
                $variant = ProductVariant::where('variant_id', $remake->variant_id)->first();
                $gia = RemakePrice::giaCho($variant);
                $cu = (float) $remake->price;
                $tongCu += $cu;

                if ($gia === null) {
                    $boQua++;
                    $tongMoi += $cu;
                    $dong[] = [$remake->id, $remake->order_id, $remake->style, $remake->size, $cu, $cu, 'giu nguyen (chua co gia)'];
                    continue;
                }

                $moi = round($gia * (float) $remake->quantity, 2);
                $tongMoi += $moi;
                $dong[] = [$remake->id, $remake->order_id, $remake->style, $remake->size, $cu, $moi, ''];

                if (abs($moi - $cu) >= 0.005 || abs($gia - (float) $remake->unit_price) >= 0.005) {
                    $doi++;
                    if (!$this->option('dry-run')) {
                        $remake->update(['unit_price' => $gia, 'price' => $moi]);
                    }
                }
            }
        });

        $this->table(['ID', 'Don', 'Style', 'Size', 'Gia cu', 'Gia moi', 'Ghi chu'], $dong);
        $this->info(sprintf(
            '%s%d remake doi gia, %d giu nguyen. Tong: $%.2f -> $%.2f',
            $this->option('dry-run') ? '[dry-run] ' : '',
            $doi,
            $boQua,
            $tongCu,
            $tongMoi
        ));

        return self::SUCCESS;
    }
}
