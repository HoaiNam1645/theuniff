<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use App\Enums\ProductCategoryType;

return new class extends Migration
{
    /**
     * Run the migrations.
     * 
     * Add category_type to products table:
     * - 'embroidery': For shirts, posters, tote bags (thêu)
     * - 'print': For tumblers, mugs (in)
     */
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->enum('category_type', ProductCategoryType::all())
                ->default(ProductCategoryType::EMBROIDERY)
                ->after('status')
                ->comment('Product category: embroidery or print');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('category_type');
        });
    }
};
