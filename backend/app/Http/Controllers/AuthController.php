<?php

namespace App\Http\Controllers;

use App\Mail\MagicLink;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;

class AuthController extends Controller
{
    public function requestLink(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email']]);

        $user = User::where('email', $data['email'])->first();

        if ($user) {
            // Six digits for the installed app; the link below still works in a browser.
            $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

            $user->forceFill([
                'login_code_hash' => Hash::make($code),
                'login_code_expires_at' => now()->addMinutes(15),
                'login_code_attempts' => 0,
            ])->save();

            $url = URL::temporarySignedRoute('auth.verify', now()->addMinutes(15), ['user' => $user->id]);

            Mail::to($user)->send(new MagicLink($url, $code));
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

    /**
     * Sign in with the six-digit code from the email. Used by the installed PWA,
     * where the link would open in a browser and store the token in the wrong place.
     */
    public function verifyCode(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'code' => ['required', 'digits:6'],
        ]);

        $user = User::where('email', $data['email'])->first();

        // Same answer for unknown email, wrong code and expired code.
        $invalid = response()->json(['message' => 'That code is invalid or has expired.'], 422);

        if (! $user || ! $user->login_code_hash || ! $user->login_code_expires_at) {
            return $invalid;
        }

        if (now()->greaterThan($user->login_code_expires_at) || $user->login_code_attempts >= 5) {
            return $invalid;
        }

        if (! Hash::check($data['code'], $user->login_code_hash)) {
            $user->increment('login_code_attempts');

            return $invalid;
        }

        // Single use: drop the code before handing out the token.
        $user->forceFill([
            'login_code_hash' => null,
            'login_code_expires_at' => null,
            'login_code_attempts' => 0,
            'email_verified_at' => $user->email_verified_at ?? now(),
        ])->save();

        return response()->json([
            'token' => $user->createToken('web', ['*'], now()->addDays(90))->plainTextToken,
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }
}
