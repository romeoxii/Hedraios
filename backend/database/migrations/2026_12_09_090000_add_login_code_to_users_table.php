<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('login_code_hash')->nullable()->after('password');
            $table->timestamp('login_code_expires_at')->nullable()->after('login_code_hash');
            $table->unsignedTinyInteger('login_code_attempts')->default(0)->after('login_code_expires_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['login_code_hash', 'login_code_expires_at', 'login_code_attempts']);
        });
    }
};
