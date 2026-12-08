<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AccountPasswordController extends Controller
{
    public function update(Request $request)
    {
        $actor = $request->user();

        abort_unless($actor, 401);

        $data = $request->validate([
            'current_password' => [
                'required',
                'string',
                'max:255',
            ],

            'password' => [
                'bail',
                'required',
                'string',
                'min:8',
                'max:72',
                'confirmed',
                'different:current_password',

                function ($attribute, $value, $fail) {
                    if (strlen($value) > 72) {
                        $fail(
                            'Password baru terlalu panjang. Maksimal 72 byte.'
                        );
                    }
                },
            ],
        ], [
            'current_password.required' =>
                'Masukkan password saat ini.',

            'password.required' =>
                'Masukkan password baru.',

            'password.min' =>
                'Password baru minimal 8 karakter.',

            'password.max' =>
                'Password baru maksimal 72 karakter.',

            'password.confirmed' =>
                'Konfirmasi password baru tidak cocok.',

            'password.different' =>
                'Password baru harus berbeda dari password saat ini.',
        ]);

        DB::transaction(function () use ($actor, $data) {
            $user = User::query()
                ->lockForUpdate()
                ->findOrFail($actor->getKey());

            if (!Hash::check(
                $data['current_password'],
                $user->password
            )) {
                throw ValidationException::withMessages([
                    'current_password' =>
                        'Password saat ini tidak sesuai.',
                ]);
            }

            $token = $actor->currentAccessToken();

            $tokens = $user->tokens();

            if ($token instanceof PersonalAccessToken) {
                abort_unless(
                    $user->tokens()
                        ->whereKey($token->getKey())
                        ->exists(),
                    401
                );

                $tokens->where(
                    'id',
                    '<>',
                    $token->getKey()
                );
            }

            $user->forceFill([
                'password' => Hash::make(
                    $data['password']
                ),

                'remember_token' => Str::random(60),
            ])->save();

            $tokens->delete();
        });

        return response()->json([
            'success' => true,

            'message' =>
                'Password berhasil diubah. Perangkat lain perlu login kembali.',
        ])->header(
            'Cache-Control',
            'private, no-store'
        );
    }
}