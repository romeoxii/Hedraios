<?php

namespace App\Http\Controllers;

use App\Models\Reading;
use Illuminate\Http\Request;
use App\Support\ImageUrls;
use Illuminate\Support\Facades\Storage;

class ReadingController extends Controller
{
    public function index(Request $request)
    {
        $rows = $request->user()->readings()->orderByDesc('date')->orderByDesc('created_at')->limit(500)->get();

        $rows->each(function (Reading $row) {
            $row->image_urls = ImageUrls::sign($row->image_urls ?? []);
        });

        return response()->json(['rows' => $rows, 'complete' => $rows->count() < 500]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'date' => ['required', 'date'],
            'reference' => ['required', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:20000'],
            'image_urls.*' => ['sometimes', 'string'],
            'image_urls' => ['array']
        ]);

        $data['notes'] ??= '';

        if (isset($data['image_urls'])) {
            $data['image_urls'] = ImageUrls::normalize($data['image_urls'], $request->user()->id);
        }

        $reading = $request->user()->readings()->create($data);

        $reading->image_urls = ImageUrls::sign($reading->image_urls ?? []);

        return response()->json($reading, 201);
    }

    public function update(Request $request, Reading $reading)
    {
        if ($request->user()->id !== $reading->user_id) {
            abort(404);
        }

        $data = $request->validate([
            'date' => ['required', 'date'],
            'reference' => ['required', 'string', 'max:150'],
            'notes' => ['nullable', 'string', 'max:20000'],
            'image_urls' => ['array'],
            'image_urls.*' => ['string'],
        ]);

        if (array_key_exists('notes', $data) && $data['notes'] === null) {
            $data['notes'] = '';
        }

        if (isset($data['image_urls'])) {
            $data['image_urls'] = ImageUrls::normalize($data['image_urls'], $request->user()->id);
        }

        $oldPaths = $reading->image_urls ?? [];

        $reading->update($data);

        $newPaths = $reading->image_urls ?? [];
        Storage::disk('local')->delete(array_values(array_diff($oldPaths, $newPaths)));
        $reading->image_urls = ImageUrls::sign($newPaths);

        return response()->json($reading);
    }

    public function destroy(Request $request, Reading $reading)
    {
        if ($request->user()->id !== $reading->user_id) {
            abort(404);
        }

        $paths = $reading->image_urls ?? [];

        $reading->delete();

        Storage::disk('local')->delete($paths);

        return response()->noContent();
    }
}
