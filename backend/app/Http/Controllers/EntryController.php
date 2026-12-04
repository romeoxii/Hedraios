<?php

namespace App\Http\Controllers;

use App\Models\Entry;
use Illuminate\Http\Request;
use App\Support\ImageUrls;
use Illuminate\Support\Facades\Storage;

class EntryController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        $rows = $request->user()->entries()->orderByDesc('created_at')->limit(500)->get();

        // sign all images
        $rows->each(function (Entry $row) {
            $row->image_urls = ImageUrls::sign($row->image_urls ?? []);
        });



        return response()->json(['rows' => $rows, 'complete' => $rows->count() < 500]);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request)
    {
        $data = $request->validate(
            [
                'body' => ['nullable', 'string', 'max:20000'],
                'mood' => ['nullable', 'string'],
                'tags' => ['array'],
                'image_urls' => ['array'],
                'image_urls.*' => ['string'],
                'created_at' => ['sometimes', 'date'],
            ]
        );

        $data['body'] ??= '';

        // normalize images for frontend easy read
        if (isset($data['image_urls'])) {
            $data['image_urls'] = ImageUrls::normalize($data['image_urls'], $request->user()->id);
        }

        $entry = $request->user()->entries()->create($data);
        $entry->refresh();
        $entry->image_urls = ImageUrls::sign($entry->image_urls ?? []);
        return response()->json($entry, 201);
    }

    /**
     * Display the specified resource.
     */
    public function show(string $id)
    {
        //
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(Request $request, Entry $entry)
    {
        // validate user
        if ($request->user()->id !== $entry->user_id) {
            abort(404);
        }
        // validate body
        $data = $request->validate(
            [
                'body' => ['required', 'string', 'max:20000'],
                'mood' => ['nullable', 'string'],
                'tags' => ['array'],
                'image_urls' => ['array'],
                'image_urls.*' => ['string'],
            ]
        );
        if (isset($data['image_urls'])) {
            $data['image_urls'] = ImageUrls::normalize($data['image_urls'], $request->user()->id);
        }



        $oldPaths = $entry->image_urls ?? [];              // before update
        // update row

        $entry->update($data);

        $newPaths = $entry->image_urls ?? [];
        Storage::disk('local')->delete(array_values(array_diff($oldPaths, $newPaths)));
        $entry->image_urls = ImageUrls::sign($newPaths);

        // return response
        return response()->json($entry);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Entry $entry, Request $request)
    {
        if ($request->user()->id !== $entry->user_id) {
            abort(404);
        }

        $paths = $entry->image_urls ?? [];

        $entry->delete();

        Storage::disk('local')->delete($paths);
        return response()->noContent();
    }
}
