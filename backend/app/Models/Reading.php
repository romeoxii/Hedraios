<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Reading extends Model
{
    use HasUuids;

    protected $fillable = ['date', 'reference', 'notes', 'image_urls', 'created_at'];

    protected function casts(): array
    {
        return [
            'date' => 'date:Y-m-d',
            'image_urls' => 'array',
        ];
    }
}
