<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Prayer extends Model
{
    use HasUuids;

    protected $fillable = ['title', 'detail', 'status', 'created_at', 'answered_at', 'user_id', 'legacy_id'];

    protected function casts()
    {
        return [
            'status' => 'string',
            'answered_at' => 'datetime',
        ];
    }
}
