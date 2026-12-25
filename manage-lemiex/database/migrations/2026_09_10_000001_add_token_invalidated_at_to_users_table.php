<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'token_invalidated_at')) {
                $table->timestamp('token_invalidated_at')->nullable()->after('last_login')->index();
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'token_invalidated_at')) {
                $table->dropIndex(['token_invalidated_at']);
                $table->dropColumn('token_invalidated_at');
            }
        });
    }
};
