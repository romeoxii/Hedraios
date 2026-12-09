<x-mail::message>
# Welcome to Hedraios

Click the button to sign in from a browser:

<x-mail::button :url="$url">
Sign in to Hedraios
</x-mail::button>

Signing in from the installed app? Enter this code instead:

# {{ $code }}

The link and the code expire in 15 minutes.

Thanks,<br>
{{ config('app.name') }}
</x-mail::message>
