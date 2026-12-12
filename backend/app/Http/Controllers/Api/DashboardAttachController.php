<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DashboardAttachController extends Controller
{
    public function show(Request $request)
    {
        abort_unless($request->user(), 401);

        $row = DB::table('dashboard_links')
            ->where('key', 'attach')
            ->first();

        abort_unless(
            $row,
            503,
            'Pengaturan Attach belum tersedia.'
        );

        return response()->json([
            'data' => [
                'url' => $row->url,
                'version' => (int) $row->version,

                'can_manage' =>
                    $request->user()->hasPermission(
                        'settings.services.manage'
                    ),
            ],
        ])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request)
    {
        abort_unless(
            $request->user()?->hasPermission(
                'settings.services.manage'
            ),
            403
        );

        if (is_string($request->input('url'))) {
            $request->merge([
                'url' => trim($request->input('url')) ?: null,
            ]);
        }

        $data = $request->validate([
            'version' => [
                'required',
                'integer',
                'min:1',
            ],

            'url' => [
                'bail',
                'nullable',
                'string',
                'max:2048',

                function ($attribute, $value, $fail) {
                    $parts = parse_url($value);

                    if (
                        !filter_var($value, FILTER_VALIDATE_URL) ||
                        !$parts ||
                        !in_array(
                            strtolower($parts['scheme'] ?? ''),
                            ['http', 'https'],
                            true
                        ) ||
                        isset($parts['user']) ||
                        isset($parts['pass'])
                    ) {
                        $fail(
                            'Gunakan link HTTP atau HTTPS yang valid, tanpa username/password.'
                        );
                    }
                },
            ],
        ]);

        DB::transaction(function () use ($request, $data) {
            $row = DB::table('dashboard_links')
                ->where('key', 'attach')
                ->lockForUpdate()
                ->first();

            abort_unless(
                $row &&
                (int) $row->version === (int) $data['version'],
                409,
                'Link sudah diubah pengelola lain. Klik Muat Ulang sebelum menyimpan.'
            );

            DB::table('dashboard_links')
                ->where('key', 'attach')
                ->update([
                    'url' => $data['url'] ?? null,
                    'version' => (int) $row->version + 1,
                    'updated_by' => $request->user()->id,
                    'updated_at' => now(),
                ]);
        });

        return $this->show($request);
    }
}