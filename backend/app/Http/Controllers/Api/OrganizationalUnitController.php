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

    private function canView(Request $request): bool
    {
        return $request->user()?->hasPermission(
            'units.view'
        ) ?? false;
    }

    private function canManage(Request $request): bool
    {
        return $request->user()?->hasPermission(
            'units.manage'
        ) ?? false;
    }

    private function forbiddenResponse(): JsonResponse
    {
        return response()->json([
            'success' => false,

            'message' =>
                'Anda tidak memiliki izin mengakses atau mengelola master unit.',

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
        if (!$this->canView($request)) {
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
        if (!$this->canView($request)) {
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

    /*
    |--------------------------------------------------------------------------
    | SINKRONISASI UNIT PENGGUNA LAMA
    |--------------------------------------------------------------------------
    */

    private function normalizeLegacyUnit(
        ?string $value
    ): string {
        return mb_strtoupper(
            trim(
                preg_replace(
                    '/\s+/u',
                    ' ',
                    $value ?? ''
                ) ?? ''
            ),
            'UTF-8'
        );
    }

    private function synchronizationUnitMap(
        bool $lock = false
    ): \Illuminate\Support\Collection {

        $query = \Illuminate\Support\Facades\DB::table(
            'organizational_units'
        )->orderBy('id');

        if ($lock) {
            $query->lockForUpdate();
        }

        return $query->get()->groupBy(
            fn ($unit) =>
                $this->normalizeLegacyUnit($unit->name)
        );
    }

    private function matchLegacyUnit(
        ?string $oldName,
        \Illuminate\Support\Collection $master
    ): array {

        $name = $this->normalizeLegacyUnit(
            $oldName
        );

        if ($name === '') {
            return [
                'status' => 'empty',
                'unit' => null,
            ];
        }

        $matches = $master->get($name);

        if (!$matches || $matches->isEmpty()) {
            return [
                'status' => 'not_found',
                'unit' => null,
            ];
        }

        if ($matches->count() !== 1) {
            return [
                'status' => 'ambiguous',
                'unit' => null,
            ];
        }

        $unit = $matches->first();

        if (!$unit->is_active) {
            return [
                'status' => 'inactive',
                'unit' => null,
            ];
        }

        return [
            'status' => 'matched',
            'unit' => $unit,
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | PREVIEW SINKRONISASI
    |--------------------------------------------------------------------------
    */

    public function previewUserSync(
        Request $request
    ): JsonResponse {

        if ($request->user()?->role !== 'superadmin') {
            return $this->forbiddenResponse();
        }

        $master = $this->synchronizationUnitMap();

        $users = \Illuminate\Support\Facades\DB::table(
            'users as u'
        )
            ->leftJoin(
                'account_profiles as p',
                'p.user_id',
                '=',
                'u.id'
            )
            ->whereNull('p.unit_id')
            ->select([
                'u.id as user_id',
                'u.name',
                'u.username',
                'p.unit_name as legacy_name',
            ])
            ->orderBy('u.name')
            ->get();

        $rows = $users->map(
            function ($user) use ($master) {

                $match = $this->matchLegacyUnit(
                    $user->legacy_name,
                    $master
                );

                $unit = $match['unit'];

                return [
                    'user_id' => (int) $user->user_id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'legacy_name' => $user->legacy_name,
                    'unit_id' => $unit
                        ? (int) $unit->id
                        : null,
                    'unit_name' => $unit?->name,
                    'status' => $match['status'],
                ];
            }
        )->values();

        $matched = $rows
            ->where('status', 'matched')
            ->count();

        return response()->json([
            'success' => true,

            'data' => [
                'summary' => [
                    'unlinked' => $rows->count(),
                    'matched' => $matched,
                    'manual' => $rows->count() - $matched,
                ],

                'rows' => $rows,
            ],
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | JALANKAN SINKRONISASI
    |--------------------------------------------------------------------------
    */

    public function applyUserSync(
        Request $request
    ): JsonResponse {

        if ($request->user()?->role !== 'superadmin') {
            return $this->forbiddenResponse();
        }

        $validated = $request->validate([
            'users' => [
                'required',
                'array',
                'min:1',
                'max:100',
            ],

            'users.*.user_id' => [
                'required',
                'integer',
                'min:1',
                'distinct',
            ],

            'users.*.unit_id' => [
                'required',
                'integer',
                'min:1',
            ],

            'users.*.legacy_name' => [
                'required',
                'string',
                'max:255',
            ],
        ]);

        $actor = $request->user();

        $result = \Illuminate\Support\Facades\DB::transaction(
            function () use (
                $validated,
                $actor,
                $request
            ) {

                $selected = collect(
                    $validated['users']
                )->sortBy('user_id')->values();

                // Kunci pengguna sebelum mengubah profil.

                $lockedUsers =
                    \Illuminate\Support\Facades\DB::table('users')
                        ->whereIn(
                            'id',
                            $selected->pluck('user_id')->all()
                        )
                        ->orderBy('id')
                        ->lockForUpdate()
                        ->pluck('id')
                        ->map(fn ($id) => (int) $id);

                // Periksa ulang master unit terbaru.

                $master =
                    $this->synchronizationUnitMap(true);

                $updated = 0;

                $skipped = [];

                foreach ($selected as $item) {

                    $userId = (int) $item['user_id'];

                    if (!$lockedUsers->contains($userId)) {

                        $skipped[] = [
                            'user_id' => $userId,
                            'reason' => 'Pengguna tidak ditemukan.',
                        ];

                        continue;
                    }

                    $profile =
                        \Illuminate\Support\Facades\DB::table(
                            'account_profiles'
                        )
                            ->where('user_id', $userId)
                            ->lockForUpdate()
                            ->first();

                    if (
                        !$profile ||
                        $profile->unit_id !== null ||
                        $profile->unit_name !==
                            $item['legacy_name']
                    ) {

                        $skipped[] = [
                            'user_id' => $userId,
                            'reason' => 'Profil telah berubah.',
                        ];

                        continue;
                    }

                    $match = $this->matchLegacyUnit(
                        $profile->unit_name,
                        $master
                    );

                    $unit = $match['unit'];

                    if (
                        $match['status'] !== 'matched' ||
                        !$unit ||
                        (int) $unit->id !==
                            (int) $item['unit_id']
                    ) {

                        $skipped[] = [
                            'user_id' => $userId,
                            'reason' => 'Master unit telah berubah.',
                        ];

                        continue;
                    }

                    $changed =
                        \Illuminate\Support\Facades\DB::table(
                            'account_profiles'
                        )
                            ->where('user_id', $userId)
                            ->whereNull('unit_id')
                            ->update([
                                'unit_id' => $unit->id,
                                'unit_name' => $unit->name,
                                'updated_at' => now(),
                            ]);

                    if (!$changed) {

                        $skipped[] = [
                            'user_id' => $userId,
                            'reason' => 'Profil tidak dapat diperbarui.',
                        ];

                        continue;
                    }

                    /*
                     * Gunakan audit log profil yang sudah ada.
                     * Tidak menyimpan password maupun token.
                     */

                    $changedFields = ['unit_id'];

                    if ($profile->unit_name !== $unit->name) {
                        $changedFields[] = 'unit_name';
                    }

                    \Illuminate\Support\Facades\DB::table(
                        'account_audit_logs'
                    )->insert([
                        'actor_user_id' => $actor->id,
                        'subject_user_id' => $userId,
                        'event' => 'profile.admin.updated',

                        'changed_fields' => json_encode(
                            $changedFields,
                            JSON_THROW_ON_ERROR
                        ),

                        'ip_address' => $request->ip(),

                        'user_agent' => substr(
                            (string) $request->userAgent(),
                            0,
                            255
                        ),

                        'created_at' => now(),
                    ]);

                    $updated++;
                }

                return [
                    'updated' => $updated,
                    'skipped' => $skipped,
                ];

            },
            3
        );

        return response()->json([
            'success' => true,

            'message' =>
                $result['updated'] .
                ' pengguna berhasil disinkronkan.',

            'data' => $result,
        ]);
    }

}
