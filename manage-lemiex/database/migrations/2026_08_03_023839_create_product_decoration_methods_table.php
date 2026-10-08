<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Capability labels: which decoration channels a product supports.
 *
 * Replaces the single-valued products.category_type so one product can be BOTH
 * embroidered and printed without being duplicated — duplicating it would split
 * the physical stock across two rows and cause false shortages.
 *
 * category_type is deliberately left in place: both run side by side until every
 * read path has moved over, so this step is reversible by code revert alone.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_decoration_methods', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->enum('method', ['embroidery', 'print']);
            $table->timestamps();

            // A product carries a given label at most once. Also serves the
            // "does product X have label Y" lookup used by the catalog filters.
            $table->unique(['product_id', 'method']);
        });

        // Backfill 1-to-1 from the existing column, so filtering by label returns
        // exactly what filtering by category_type returned.
        DB::statement("
            INSERT INTO product_decoration_methods (product_id, method, created_at, updated_at)
            SELECT id, category_type, NOW(), NOW()
            FROM products
            WHERE category_type IN ('embroidery', 'print')
              AND deleted_at IS NULL
        ");
    }

    public function down(): void
    {
        Schema::dropIfExists('product_decoration_methods');
    }
};
