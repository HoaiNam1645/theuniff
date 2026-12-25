<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nhat ky thao tac thiet ke theo tung item (trang Designs): doi trang thai,
 * tai len / thay / xoa file, cap nhat file qua API, danh dau No Design.
 * Chi ghi them, khong sua / xoa.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('design_logs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_item_id');
            $table->unsignedBigInteger('order_id')->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('actor_name', 120)->nullable(); // ten luc thao tac (giu lai khi user doi ten / bi xoa)
            $table->string('action', 40);                  // status_changed | file_uploaded | file_replaced | file_deleted | file_updated_api | no_design_marked
            $table->string('side', 20)->nullable();        // front | back | sleeve_left | sleeve_right
            $table->string('from_value', 40)->nullable();  // trang thai cu
            $table->string('to_value', 40)->nullable();    // trang thai moi
            $table->string('file_name', 255)->nullable();
            $table->text('file_url')->nullable();
            $table->string('old_file_name', 255)->nullable();
            $table->text('old_file_url')->nullable();
            $table->string('source', 10)->default('web');  // web | api
            $table->string('ip', 45)->nullable();
            $table->string('note', 500)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['order_item_id', 'created_at']);
            $table->index('order_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('design_logs');
    }
};
