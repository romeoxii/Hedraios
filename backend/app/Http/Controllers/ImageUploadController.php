<?php

namespace App\Http\Controllers;

use App\Support\ImageUrls;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rules\File;

class ImageUploadController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'image' => ['required', File::types(['jpeg', 'png', 'webp'])->max(10240)],
        ]);

        $path = $data['image']->store('images/' . $request->user()->id, 'local');

        return response()->json([
            'path' => $path,
            'url' => Storage::disk('local')->temporaryUrl($path, now()->addMinutes(60)),
        ], 201);
    }

    public function destroy(Request $request)
    {
        $data = $request->validate([
            'path' => ['required', 'string'],
        ]);

        // ownership check: foreign prefix → 422, signed URL → bare path.
        $path = ImageUrls::normalize([$data['path']], $request->user()->id)[0];

        Storage::disk('local')->delete($path);

        return response()->noContent();
    }
}
