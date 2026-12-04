<?php

namespace App\Http\Controllers;

use App\Mail\MagicLink;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;

class AuthController extends Controller
{
    public function requestLink(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email']]);

        $user = User::where('email', $data['email'])->first();

        if ($user) {
            $url = URL::temporarySignedRoute('auth.verify', now()->addMinutes(15), ['user' => $user->id]);

            Mail::to($user)->send(new MagicLink($url));
        };

        return response()->json(['message' => 'If that address exists, a link is on its way.']);
    }

    public function verify(User $user)
    {
        $token = $user->createToken('web', ['*'], (now()->addDays(90)))->plainTextToken;

        if (! $user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        return redirect()->away(config('services.hedraios.frontend_url') . '/auth/callback#token=' . $token);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }
}
