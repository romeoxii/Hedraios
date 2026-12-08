<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Entry extends Model
{
    use HasUuids;

    protected $fillable = ['body', 'mood', 'tags', 'image_urls', 'created_at', 'user_id', 'legacy_id'];

    protected function casts(): array
    {
        return [
            'tags' => 'array',
            'image_urls' => 'array',
        ];
    }
}
