<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('entries', function (Blueprint $table) {
            $table->string('legacy_id')->nullable()->unique()->after('id');
            $table->index('legacy_id');
        });
        Schema::table('prayers', function (Blueprint $table) {
            $table->string('legacy_id')->nullable()->unique()->after('id');
            $table->index('legacy_id');
        });
        Schema::table('readings', function (Blueprint $table) {
            $table->string('legacy_id')->nullable()->unique()->after('id');
            $table->index('legacy_id');
        });
    }

    public function down(): void
    {
        Schema::table('entries', function (Blueprint $table) {
            $table->dropUnique(['legacy_id']);
            $table->dropColumn('legacy_id');
        });
        Schema::table('prayers', function (Blueprint $table) {
            $table->dropUnique(['legacy_id']);
            $table->dropColumn('legacy_id');
        });
        Schema::table('readings', function (Blueprint $table) {
            $table->dropUnique(['legacy_id']);
            $table->dropColumn('legacy_id');
        });
    }
};
