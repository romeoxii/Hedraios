<?php

namespace App\Http\Controllers;

use App\Models\Prayer;
use Illuminate\Http\Request;

class PrayerController extends Controller
{
    public function index(Request $request)
    {
        $rows = $request->user()->prayers()->orderByDesc('created_at')->limit(500)->get();

        return response()->json(['rows' => $rows, 'complete' => $rows->count() < 500]);
    }


    public function store(Request $request)
    {
        // validate input
        $data = $request->validate([
            'title' => ['required', 'string', 'max:150'],
            'detail' => ['nullable', 'string', 'max:20000'],
            'status' => ['required', 'in:active,answered'],
            'created_at' => ['sometimes', 'date'],
        ]);

        $data['detail'] ??= '';

        $prayer = $request->user()->prayers()->create($data);
        $prayer->refresh();

        return response()->json($prayer, 201);
    }

    public function update(Request $request, Prayer $prayer)
    {
        if ($request->user()->id !== $prayer->user_id) {
            abort(404);
        }

        $data = $request->validate([
            'title' => ['required', 'string', 'max:150'],
            'detail' => ['nullable', 'string', 'max:20000'],
            'status' => ['required', 'in:active,answered'],
            'answered_at' => ['nullable', 'date'],
        ]);

        if (array_key_exists('detail', $data) && $data['detail'] === null) {
            $data['detail'] = '';   // keep the column NOT NULL
        }
        $prayer->update($data);

        return response()->json($prayer);
    }

    public function destroy(Request $request, Prayer $prayer)
    {
        if ($request->user()->id !== $prayer->user_id) {
            abort(404);
        }

        $prayer->delete();

        return response()->noContent();
    }
}
