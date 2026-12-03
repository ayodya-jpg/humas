<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ServiceContactController extends Controller
{
    private function formatContact(object $contact): array
    {
        return [
            'id' => (int) $contact->id,

            'service_key' => $contact->service_key,

            'service_label' => $contact->service_label,

            'service_group' => $contact->service_group,

            'pic_name' => $contact->pic_name,

            'phone' => $contact->phone,

            'email' => $contact->email,

            'is_active' => (bool) $contact->is_active,

            'updated_at' => $contact->updated_at,
        ];
    }

    private function requirePermission(
        Request $request,
        string $permission
    ): void {
        abort_unless(
            $request->user()?->hasPermission($permission),
            403,
            'Anda tidak memiliki izin mengakses kontak layanan.'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | DAFTAR KONTAK AKTIF UNTUK PENGGUNA
    |--------------------------------------------------------------------------
    */

    public function index(Request $request): JsonResponse
    {
        abort_unless($request->user(), 401);

        $contacts = DB::table('service_contacts')
            ->where('is_active', true)
            ->orderBy('id')
            ->get()
            ->map(fn ($contact) =>
                $this->formatContact($contact)
            )
            ->values();

        return response()->json([
            'success' => true,
            'data' => $contacts,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | DAFTAR KONTAK SUPERADMIN
    |--------------------------------------------------------------------------
    */

    public function adminIndex(Request $request): JsonResponse
    {
        $this->requirePermission(
            $request,
            'settings.contacts.view'
        );

        $contacts = DB::table('service_contacts')
            ->orderBy('id')
            ->get()
            ->map(fn ($contact) =>
                $this->formatContact($contact)
            )
            ->values();

        return response()->json([
            'success' => true,
            'data' => $contacts,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE KONTAK
    |--------------------------------------------------------------------------
    */

    public function update(
        Request $request,
        int $contact
    ): JsonResponse {

        $this->requirePermission(
            $request,
            'settings.contacts.manage'
        );

        $validated = $request->validate([

            'pic_name' => [
                'required',
                'string',
                'max:150',
            ],

            'phone' => [
                'nullable',
                'string',
                'max:30',
                'regex:/^[+0-9 ()-]+$/',
            ],

            'email' => [
                'nullable',
                'email:rfc',
                'max:255',
            ],

            'is_active' => [
                'required',
                'boolean',
            ],

        ]);

        $name = trim($validated['pic_name']);

        if ($name === '') {
            throw ValidationException::withMessages([
                'pic_name' => ['Nama PIC wajib diisi.'],
            ]);
        }

        $phone = preg_replace(
            '/\D/',
            '',
            $validated['phone'] ?? ''
        );

        if (str_starts_with($phone, '0')) {

            $phone = '62' . substr($phone, 1);

        } elseif (str_starts_with($phone, '8')) {

            $phone = '62' . $phone;

        }

        if (
            $phone !== '' &&
            !preg_match('/^628\d{7,12}$/', $phone)
        ) {
            throw ValidationException::withMessages([
                'phone' => [
                    'Masukkan nomor WhatsApp Indonesia yang valid.',
                ],
            ]);
        }

        $phone = $phone !== '' ? $phone : null;

        $email = $validated['email'] ?? null;

        $isActive = (bool) $validated['is_active'];

        if ($isActive && !$phone && !$email) {

            throw ValidationException::withMessages([
                'phone' => [
                    'Isi WhatsApp atau email sebelum mengaktifkan kontak.',
                ],
            ]);

        }

        $updated = DB::transaction(function () use (
            $contact,
            $request,
            $name,
            $phone,
            $email,
            $isActive
        ) {

            $existing = DB::table('service_contacts')
                ->where('id', $contact)
                ->lockForUpdate()
                ->first();

            abort_unless(
                $existing,
                404,
                'Kontak layanan tidak ditemukan.'
            );

            DB::table('service_contacts')
                ->where('id', $contact)
                ->update([
                    'pic_name' => $name,
                    'phone' => $phone,
                    'email' => $email,
                    'is_active' => $isActive,
                    'updated_by' => $request->user()->id,
                    'updated_at' => now(),
                ]);

            return DB::table('service_contacts')
                ->where('id', $contact)
                ->first();

        });

        return response()->json([
            'success' => true,
            'message' => 'Kontak layanan berhasil diperbarui.',
            'data' => $this->formatContact($updated),
        ]);
    }
}
