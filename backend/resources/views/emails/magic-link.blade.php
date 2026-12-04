<x-mail::message>
# Welcome to Hedraios

Please click the button below to log in to your account.

<x-mail::button :url="$url">
Log in to Hedraios
</x-mail::button>

Or paste this link into your browser:

{{ $url }}

Thanks,<br>
{{ config('app.name') }}
</x-mail::message>