<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OrganizationalUnit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class OrganizationalUnitController extends Controller
{
    /*
    |--------------------------------------------------------------------------
    | PEMERIKSAAN HAK AKSES
    |--------------------------------------------------------------------------
    */

    private function canManage(Request $request): bool
    {
        return $request->user()?->role === 'superadmin';
    }

    private function forbiddenResponse(): JsonResponse
    {
        return response()->json([
            'success' => false,

            'message' =>
                'Hanya Superadmin yang dapat mengelola master unit.',

            'data' => null,
        ], 403);
    }

    /*
    |--------------------------------------------------------------------------
    | NORMALISASI NAMA UNIT
    |--------------------------------------------------------------------------
    |
    | Nama unit disimpan menggunakan huruf kapital.
    | Spasi berlebih dihilangkan untuk menjaga konsistensi.
    |
    */

    private function normalizeName(Request $request): void
    {
        $name = $request->input('name');

        if (is_string($name)) {
            $request->merge([
                'name' => mb_strtoupper(
                    trim(
                        preg_replace('/\s+/u', ' ', $name) ?? $name
                    ),
                    'UTF-8'
                ),
            ]);
        }
    }

    /*
    |--------------------------------------------------------------------------
    | DAFTAR UNIT AKTIF
    |--------------------------------------------------------------------------
    |
    | Dapat diakses seluruh pengguna yang sudah login.
    |
    | Digunakan untuk:
    | - Tambah User
    | - Edit Profil
    | - Merchandise
    | - Layanan HUMAS
    | - Peminjaman SEKPiM
    | - Jadwal Direktorat
    |
    */

    public function index(Request $request): JsonResponse
    {
        if (!$request->user()) {
            return response()->json([
                'success' => false,
                'message' => 'Silakan login terlebih dahulu.',
                'data' => null,
            ], 401);
        }

        $units = OrganizationalUnit::query()
            ->active()
            ->alphabetical()
            ->get([
                'id',
                'name',
                'is_active',
            ]);

        return response()->json([
            'success' => true,

            'message' =>
                'Daftar unit aktif berhasil diambil.',

            'data' => $units,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | DAFTAR MASTER UNIT
    |--------------------------------------------------------------------------
    |
    | Khusus Superadmin.
    | Menampilkan unit aktif dan nonaktif.
    |
    */

    public function adminIndex(Request $request): JsonResponse
    {
        if (!$this->canManage($request)) {
            return $this->forbiddenResponse();
        }

        $validated = $request->validate([
            'search' => [
                'nullable',
                'string',
                'max:150',
            ],

            'status' => [
                'nullable',
                Rule::in([
                    'all',
                    'active',
                    'inactive',
                ]),
            ],
        ]);

        $search = trim(
            $validated['search'] ?? ''
        );

        $status = $validated['status'] ?? 'all';

        $query = OrganizationalUnit::query();

        /*
         * FILTER PENCARIAN
         */

        if ($search !== '') {
            $query->where(
                'name',
                'like',
                '%' . $search . '%'
            );
        }

        /*
         * FILTER STATUS
         */

        if ($status === 'active') {
            $query->active();
        }

        if ($status === 'inactive') {
            $query->inactive();
        }

        $units = $query
            ->alphabetical()
            ->get();

        return response()->json([
            'success' => true,

            'message' =>
                'Master data unit berhasil diambil.',

            'data' => $units,

            'summary' => [
                'total' =>
                    OrganizationalUnit::query()->count(),

                'active' =>
                    OrganizationalUnit::active()->count(),

                'inactive' =>
                    OrganizationalUnit::inactive()->count(),
            ],
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | DETAIL UNIT
    |--------------------------------------------------------------------------
    */

    public function show(
        Request $request,
        OrganizationalUnit $unit
    ): JsonResponse {
        if (!$this->canManage($request)) {
            return $this->forbiddenResponse();
        }

        return response()->json([
            'success' => true,

            'message' =>
                'Detail unit berhasil diambil.',

            'data' => $unit,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | TAMBAH UNIT BARU
    |--------------------------------------------------------------------------
    */

    public function store(Request $request): JsonResponse
    {
        if (!$this->canManage($request)) {
            return $this->forbiddenResponse();
        }

        $this->normalizeName($request);

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:2',
                'max:150',
                Rule::unique(
                    'organizational_units',
                    'name'
                ),
            ],

            'is_active' => [
                'sometimes',
                'boolean',
            ],
        ], [
            'name.required' =>
                'Nama unit wajib diisi.',

            'name.min' =>
                'Nama unit minimal dua karakter.',

            'name.max' =>
                'Nama unit maksimal 150 karakter.',

            'name.unique' =>
                'Nama unit sudah terdaftar.',

            'is_active.boolean' =>
                'Status unit tidak valid.',
        ]);

        $unit = OrganizationalUnit::query()
            ->create([
                'name' =>
                    $validated['name'],

                'is_active' =>
                    $validated['is_active'] ?? true,
            ]);

        return response()->json([
            'success' => true,

            'message' =>
                'Unit baru berhasil ditambahkan.',

            'data' => $unit,
        ], 201);
    }

    /*
    |--------------------------------------------------------------------------
    | EDIT NAMA DAN STATUS UNIT
    |--------------------------------------------------------------------------
    */

    public function update(
        Request $request,
        OrganizationalUnit $unit
    ): JsonResponse {
        if (!$this->canManage($request)) {
            return $this->forbiddenResponse();
        }

        $this->normalizeName($request);

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:2',
                'max:150',

                Rule::unique(
                    'organizational_units',
                    'name'
                )->ignore($unit->id),
            ],

            'is_active' => [
                'sometimes',
                'boolean',
            ],
        ], [
            'name.required' =>
                'Nama unit wajib diisi.',

            'name.min' =>
                'Nama unit minimal dua karakter.',

            'name.max' =>
                'Nama unit maksimal 150 karakter.',

            'name.unique' =>
                'Nama unit sudah digunakan oleh unit lain.',

            'is_active.boolean' =>
                'Status unit tidak valid.',
        ]);

        $unit->update([
            'name' =>
                $validated['name'],

            'is_active' =>
                $validated['is_active'] ??
                $unit->is_active,
        ]);

        return response()->json([
            'success' => true,

            'message' =>
                'Data unit berhasil diperbarui.',

            'data' => $unit->fresh(),
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | AKTIFKAN / NONAKTIFKAN UNIT
    |--------------------------------------------------------------------------
    |
    | Unit tidak dihapus secara permanen.
    | Hal ini menjaga keterlacakan data pengguna
    | dan pengajuan yang sudah menggunakan unit.
    |
    */

    public function updateStatus(
        Request $request,
        OrganizationalUnit $unit
    ): JsonResponse {
        if (!$this->canManage($request)) {
            return $this->forbiddenResponse();
        }

        $validated = $request->validate([
            'is_active' => [
                'required',
                'boolean',
            ],
        ], [
            'is_active.required' =>
                'Status unit wajib ditentukan.',

            'is_active.boolean' =>
                'Status unit tidak valid.',
        ]);

        $unit->update([
            'is_active' =>
                $validated['is_active'],
        ]);

        return response()->json([
            'success' => true,

            'message' =>
                $unit->is_active
                    ? 'Unit berhasil diaktifkan.'
                    : 'Unit berhasil dinonaktifkan.',

            'data' => $unit->fresh(),
        ]);
    }
}
