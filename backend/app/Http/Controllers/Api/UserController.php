<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\UserDelegation;
use App\Services\SystemActionLog;
use App\Models\OrganizationalUnit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

class UserController extends Controller
{
    /**
     * Daftar role yang diperbolehkan.
     */
    private const AVAILABLE_ROLES = [
        'superadmin',
        'admin',
        'admin_humas',
        'admin_sekpim',
        'user',
    ];

    /**
     * Menampilkan daftar user.
     *
     * Dapat diakses oleh:
     * - superadmin;
     * - akun dengan users.view;
     * - akun dengan users.manage.
     */
    public function index(
        Request $request
    ): JsonResponse {
        if (
            !$this->canViewUsers(
                $request
            )
        ) {
            return $this->forbiddenResponse(
                'Akun tidak memiliki izin melihat daftar user.'
            );
        }

        $profiles = DB::table('account_profiles as p')
            ->leftJoin(
                'organizational_units as o',
                'o.id',
                '=',
                'p.unit_id'
            )
            ->select([
                'p.user_id',
                'p.unit_id',
                DB::raw('COALESCE(o.name, p.unit_name) as unit_name'),
            ])
            ->get()
            ->keyBy('user_id');

        $users = User::query()
            ->latest('created_at')
            ->get()
            ->map(
                fn (User $user): array =>
                    $this->transformUser(
                        $user,
                        $profiles->get(
                            $user->id,
                            (object) []
                        )
                    )
            )
            ->values();

        return response()->json([
            'success' => true,
            'message' => 'Daftar user berhasil diambil.',
            'data' => $users,
        ]);
    }

    /**
     * Menampilkan detail user.
     *
     * Dapat diakses oleh:
     * - superadmin;
     * - akun dengan users.view;
     * - akun dengan users.manage.
     */
    public function show(
        Request $request,
        User $user
    ): JsonResponse {
        if (
            !$this->canViewUsers(
                $request
            )
        ) {
            return $this->forbiddenResponse(
                'Akun tidak memiliki izin melihat detail user.'
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'Detail user berhasil diambil.',
            'data' => $this->transformUser(
                $user
            ),
        ]);
    }

    /**
     * Membuat user baru.
     *
     * Pengelolaan akun hanya boleh dilakukan oleh superadmin.
     */
    public function store(
        Request $request
    ): JsonResponse {
        if (!$request->user()?->hasPermission('users.create')) {
            return $this->forbiddenResponse(
                'Anda tidak memiliki izin menambahkan akun.'
            );
        }

        /*
        |--------------------------------------------------------------------------
        | VALIDASI DATA USER
        |--------------------------------------------------------------------------
        */

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:3',
                'max:255',
            ],

            'username' => [
                'required',
                'string',
                'min:3',
                'max:100',
                'regex:/^[a-zA-Z0-9._-]+$/',
                'unique:users,username',
            ],

            'email' => [
                'required',
                'email',
                'max:255',
                'unique:users,email',
            ],

            'password' => [
                'required',
                'string',
                'min:6',
                'max:255',
                'confirmed',
            ],

            'role' => [
                'required',
                Rule::in(self::AVAILABLE_ROLES),
            ],

            'unit_id' => [
                'required',
                'integer',

                Rule::exists(
                    'organizational_units',
                    'id'
                )->where(
                    'is_active',
                    true
                ),
            ],

            'permissions' => [
                'sometimes',
                'array',
            ],

            'permissions.*' => [
                'required',
                'string',

                Rule::in(
                    User::AVAILABLE_PERMISSIONS
                ),
            ],

        ], [
            'name.required' =>
                'Nama user wajib diisi.',

            'name.min' =>
                'Nama user minimal tiga karakter.',

            'name.max' =>
                'Nama user maksimal 255 karakter.',

            'username.required' =>
                'Username wajib diisi.',

            'username.min' =>
                'Username minimal tiga karakter.',

            'username.max' =>
                'Username maksimal 100 karakter.',

            'username.regex' =>
                'Username hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda hubung.',

            'username.unique' =>
                'Username sudah digunakan oleh akun lain.',

            'email.required' =>
                'Email wajib diisi.',

            'email.email' =>
                'Format email tidak valid.',

            'email.max' =>
                'Email maksimal 255 karakter.',

            'email.unique' =>
                'Email sudah digunakan oleh akun lain.',

            'password.required' =>
                'Password wajib diisi.',

            'password.min' =>
                'Password minimal enam karakter.',

            'password.max' =>
                'Password maksimal 255 karakter.',

            'password.confirmed' =>
                'Konfirmasi password tidak sesuai.',

            'role.required' =>
                'Role wajib dipilih.',

            'role.in' =>
                'Role yang dipilih tidak valid.',

            'unit_id.required' =>
                'Unit atau Program Studi wajib dipilih.',

            'unit_id.integer' =>
                'Unit yang dipilih tidak valid.',

            'unit_id.exists' =>
                'Unit tidak ditemukan atau sudah dinonaktifkan.',

            'permissions.array' =>
                'Format permission tidak valid.',

            'permissions.*.required' =>
                'Permission tidak boleh kosong.',

            'permissions.*.in' =>
                'Terdapat permission yang tidak valid.',
        ]);

        /*
        |--------------------------------------------------------------------------
        | NORMALISASI PERMISSION
        |--------------------------------------------------------------------------
        */

        $permissionInput =
            array_key_exists(
                'permissions',
                $validated
            )
                ? $validated['permissions']
                : null;

        $permissions =
            User::normalizePermissions(
                $permissionInput,
                $validated['role']
            );

        /*
        |--------------------------------------------------------------------------
        | SIMPAN USER DAN PROFIL
        |--------------------------------------------------------------------------
        */

        try {
            $result = DB::transaction(
                function () use (
                    $validated,
                    $permissions,
                    $request
                ): array {

                    $actor = User::query()
                        ->lockForUpdate()
                        ->findOrFail($request->user()->id);

                    abort_unless(
                        $actor->hasPermission('users.create'),
                        403,
                        'Anda tidak memiliki izin membuat akun.'
                    );

                    if (!$actor->isSuperadmin()) {

                        abort_unless(
                            $validated['role'] === 'user',
                            403,
                            'Hanya Superadmin yang dapat menentukan role administratif.'
                        );

                        $permissions = User::normalizePermissions(
                            $validated['permissions'] ?? [],
                            'user'
                        );

                        abort_unless(
                            $permissions === [] ||
                            UserDelegation::canGrant(
                                $actor,
                                $permissions
                            ),
                            403,
                            'Permission yang diberikan melebihi kewenangan Anda.'
                        );
                    }

                    /*
                     * Pastikan unit masih aktif
                     * sebelum akun disimpan.
                     */

                    $unit = OrganizationalUnit::query()
                        ->whereKey(
                            $validated['unit_id']
                        )
                        ->active()
                        ->lockForUpdate()
                        ->first();

                    if (!$unit) {
                        throw ValidationException::withMessages([
                            'unit_id' => [
                                'Unit tidak ditemukan atau sudah dinonaktifkan.',
                            ],
                        ]);
                    }

                    /*
                     * Buat akun pengguna.
                     */

                    $user = User::query()->create([
                        'name' => trim(
                            $validated['name']
                        ),

                        'username' => trim(
                            $validated['username']
                        ),

                        'email' => strtolower(
                            trim(
                                $validated['email']
                            )
                        ),

                        'password' =>
                            $validated['password'],

                        'role' =>
                            $validated['role'],

                        'permissions' =>
                            $permissions,
                    ]);

                    /*
                     * Buat profil pengguna.
                     *
                     * unit_id menjadi referensi master.
                     * unit_name dipertahankan untuk
                     * kompatibilitas fitur lama.
                     */

                    $now = now();

                    DB::table('account_profiles')
                        ->insert([
                            'user_id' => $user->id,

                            'unit_id' => $unit->id,

                            'unit_name' => $unit->name,

                            'phone_number' => null,

                            'job_title' => null,

                            'created_at' => $now,

                            'updated_at' => $now,
                        ]);

                    return [
                        'user' => $user,
                        'unit' => $unit,
                    ];
                }
            );

            return response()->json([
                'success' => true,

                'message' =>
                    'User berhasil ditambahkan.',

                'data' => [
                    ...$this->transformUser(
                        $result['user']
                    ),

                    'unit_id' =>
                        $result['unit']->id,

                    'unit_name' =>
                        $result['unit']->name,
                ],

            ], 201);

        } catch (ValidationException $error) {

            throw $error;

        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) {
            throw $error;
        } catch (Throwable $error) {

            report($error);

            return response()->json([
                'success' => false,

                'message' =>
                    'User gagal ditambahkan.',

                'data' => null,

            ], 500);
        }
    }

/**
     * Memperbarui user.
     *
     * Pengelolaan akun hanya boleh dilakukan oleh superadmin.
     */
    public function update(
        Request $request,
        User $user
    ): JsonResponse {

        $actor = $request->user();

        abort_unless(
            $actor instanceof User &&
            UserDelegation::canEdit($actor, $user),
            403,
            'Anda tidak memiliki izin mengubah akun ini.'
        );

        /*
         * Permission-only dapat mengubah hak akses,
         * tetapi tidak dapat mengubah informasi akun.
         */

        if (!$actor->hasPermission('users.update')) {
            return $this->updatePermissionsOnly(
                $request,
                $user
            );
        }

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:3',
                'max:255',
            ],

            'username' => [
                'required',
                'string',
                'min:3',
                'max:100',
                'regex:/^[a-zA-Z0-9._-]+$/',

                Rule::unique(
                    'users',
                    'username'
                )->ignore(
                    $user->id
                ),
            ],

            'email' => [
                'required',
                'email',
                'max:255',

                Rule::unique(
                    'users',
                    'email'
                )->ignore(
                    $user->id
                ),
            ],

            'password' => [
                'nullable',
                'string',
                'min:6',
                'max:255',
                'confirmed',
            ],

            'role' => [
                'required',
                Rule::in(
                    self::AVAILABLE_ROLES
                ),
            ],

            'unit_id' => [
                'required',
                'integer',
                Rule::exists('organizational_units', 'id'),
            ],

            'permissions' => [
                'sometimes',
                'array',
            ],

            'permissions.*' => [
                'required',
                'string',
                Rule::in(
                    User::AVAILABLE_PERMISSIONS
                ),
            ],
        ], [
            'name.required' => 'Nama user wajib diisi.',
            'name.min' => 'Nama user minimal tiga karakter.',
            'name.max' => 'Nama user maksimal 255 karakter.',

            'username.required' => 'Username wajib diisi.',
            'username.min' => 'Username minimal tiga karakter.',
            'username.max' => 'Username maksimal 100 karakter.',
            'username.regex' => 'Username hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda hubung.',
            'username.unique' => 'Username sudah digunakan oleh akun lain.',

            'email.required' => 'Email wajib diisi.',
            'email.email' => 'Format email tidak valid.',
            'email.max' => 'Email maksimal 255 karakter.',
            'email.unique' => 'Email sudah digunakan oleh akun lain.',

            'password.min' => 'Password minimal enam karakter.',
            'password.max' => 'Password maksimal 255 karakter.',
            'password.confirmed' => 'Konfirmasi password tidak sesuai.',

            'role.required' => 'Role wajib dipilih.',
            'role.in' => 'Role yang dipilih tidak valid.',

            'unit_id.required' => 'Unit wajib dipilih.',
            'unit_id.integer' => 'Unit tidak valid.',
            'unit_id.exists' => 'Unit tidak ditemukan.',

            'permissions.array' => 'Format permission tidak valid.',
            'permissions.*.required' => 'Permission tidak boleh kosong.',
            'permissions.*.in' => 'Terdapat permission yang tidak valid.',
        ]);

        $authenticatedUser =
            $request->user();

        /*
         * Superadmin yang sedang login tidak boleh
         * menurunkan role akunnya sendiri.
         */
        if (
            (int) $authenticatedUser->id ===
                (int) $user->id &&
            $user->role ===
                'superadmin' &&
            $validated['role'] !==
                'superadmin'
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Role akun superadmin yang sedang digunakan tidak dapat diturunkan.',
                'data' => null,
            ], 422);
        }

        /*
         * Superadmin terakhir tidak boleh diturunkan menjadi role lain,
         * meskipun yang mengubah adalah superadmin berbeda.
         */
        if (
            $user->role ===
                'superadmin' &&
            $validated['role'] !==
                'superadmin' &&
            $this->isLastSuperadmin(
                $user
            )
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Superadmin terakhir tidak dapat diturunkan role-nya.',
                'data' => null,
            ], 422);
        }

        $permissionInput =
            array_key_exists(
                'permissions',
                $validated
            )
                ? $validated['permissions']
                : null;

        $permissions =
            User::normalizePermissions(
                $permissionInput,
                $validated['role']
            );

        $payload = [
            'name' => trim(
                $validated['name']
            ),

            'username' => trim(
                $validated['username']
            ),

            'email' => strtolower(
                trim(
                    $validated['email']
                )
            ),

            'role' =>
                $validated['role'],

            'permissions' =>
                $permissions,
        ];

        /*
         * Password tidak berubah apabila kosong atau tidak dikirim.
         */
        if (
            isset(
                $validated['password']
            ) &&
            trim(
                $validated['password']
            ) !== ''
        ) {
            $payload['password'] =
                $validated['password'];
        }

        try {
            DB::transaction(
                function () use (
                    $user,
                    $payload,
                    $authenticatedUser, $validated ): void {

                    $authenticatedUser = User::query()
                        ->lockForUpdate()
                        ->findOrFail($authenticatedUser->id);

                    $user = User::query()
                        ->lockForUpdate()
                        ->findOrFail($user->id);

                    abort_unless(
                        $authenticatedUser->hasPermission('users.update') &&
                        UserDelegation::canTarget(
                            $authenticatedUser,
                            $user
                        ),
                        403,
                        'Anda tidak memiliki izin mengubah akun ini.'
                    );

                    if (!$authenticatedUser->isSuperadmin()) {

                        abort_unless(
                            $payload['role'] === $user->role,
                            403,
                            'Hanya Superadmin yang dapat mengubah role.'
                        );

                        abort_unless(
                            !array_key_exists('password', $payload),
                            403,
                            'Reset password langsung hanya dapat dilakukan Superadmin.'
                        );

                        if (!array_key_exists(
                            'permissions',
                            $validated
                        )) {
                            $payload['permissions'] =
                                $user->getStoredPermissionList();
                        }

                        $requestedPermissions =
                            User::normalizePermissions(
                                $payload['permissions'],
                                $user->role
                            );

                        if (
                            $requestedPermissions !==
                            $user->getPermissionList()
                        ) {
                            abort_unless(
                                UserDelegation::canGrant(
                                    $authenticatedUser,
                                    $requestedPermissions
                                ),
                                403,
                                'Anda tidak memiliki kewenangan memberikan permission tersebut.'
                            );
                        }

                        $payload['permissions'] =
                            $requestedPermissions;
                    }

                    $identityChanged =
                        $user->username !== $payload['username'] ||
                        $user->email !== $payload['email'];

                    if ($user->email !== $payload['email']) {
                        $payload['email_verified_at'] = null;
                    }

                    $roleChanged =
                        $user->role !==
                        $payload['role'];

                    $permissionsChanged =
                        $user->getPermissionList() !==
                        User::normalizePermissions(
                            $payload['permissions'],
                            $payload['role']
                        );

                    $passwordChanged =
                        array_key_exists(
                            'password',
                            $payload
                        );



                    $oldProfile = DB::table('account_profiles')
                        ->where('user_id', $user->id)
                        ->first();

                    $unit = OrganizationalUnit::query()
                        ->whereKey($validated['unit_id'])
                        ->lockForUpdate()
                        ->first();

                    if (
                        !$unit ||
                        (
                            !$unit->is_active &&
                            (int) ($oldProfile?->unit_id ?? 0) !==
                            (int) $unit->id
                        )
                    ) {
                        throw ValidationException::withMessages([
                            'unit_id' => [
                                'Pilih unit yang masih aktif.',
                            ],
                        ]);
                    }

                    $user->update($payload);

                    if (
                        array_key_exists(
                            'email_verified_at',
                            $payload
                        )
                    ) {
                        $user->forceFill([
                            'email_verified_at' => null,
                        ])->save();
                    }

                    if ($permissionsChanged) {
                        SystemActionLog::record(
                            actor: $authenticatedUser,
                            service: 'users',
                            action: 'permissions_updated',
                            targetId: (string) $user->id,
                            targetCode: '@'.$user->username
                        );
                    }

                    DB::table('account_profiles')->upsert(
                        [
                            [
                                'user_id' => $user->id,
                                'unit_id' => $unit->id,
                                'unit_name' => $unit->name,
                                'created_at' => now(),
                                'updated_at' => now(),
                            ],
                        ],
                        ['user_id'],
                        [
                            'unit_id',
                            'unit_name',
                            'updated_at',
                        ]
                    );

                    /*
                     * Hapus token akun yang diubah apabila terjadi
                     * perubahan keamanan penting.
                     *
                     * Token akun superadmin yang sedang login tidak dihapus
                     * supaya tidak langsung logout dari sesi aktif.
                     */
                    if (
                        (
                            $roleChanged ||
                            $passwordChanged ||
                            $identityChanged
                        ) &&
                        (int) $user->id !==
                            (int) $authenticatedUser->id
                    ) {
                        $user->tokens()->delete();
                    }
                }
            );

            $user->refresh();

            return response()->json([
                'success' => true,
                'message' => 'User berhasil diperbarui.',
                'data' => $this->transformUser(
                    $user
                ),
            ]);
        } catch (ValidationException $error) {
            throw $error;
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) {
            throw $error;
        } catch (Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'User gagal diperbarui.',
                'data' => null,
            ], 500);
        }
    }

    /**
     * Menghapus user.
     *
     * Pengelolaan akun hanya boleh dilakukan oleh superadmin.
     */
    public function destroy(
        Request $request,
        User $user
    ): JsonResponse {

        abort_unless(
            $request->user() instanceof User &&
            UserDelegation::canDelete(
                $request->user(),
                $user
            ),
            403,
            'Anda tidak memiliki izin menghapus akun ini.'
        );

        $authenticatedUser =
            $request->user();

        /*
         * Akun yang sedang login tidak boleh menghapus dirinya sendiri.
         */
        if (
            (int) $authenticatedUser->id ===
            (int) $user->id
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Akun yang sedang login tidak dapat dihapus.',
                'data' => null,
            ], 422);
        }

        /*
         * Superadmin terakhir tidak boleh dihapus.
         */
        if (
            $user->role ===
                'superadmin' &&
            $this->isLastSuperadmin(
                $user
            )
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Superadmin terakhir tidak dapat dihapus.',
                'data' => null,
            ], 422);
        }

        try {
            DB::transaction(
                function () use (
                    $user,
                    $authenticatedUser
                ): void {

                    $actor = User::query()
                        ->lockForUpdate()
                        ->findOrFail($authenticatedUser->id);

                    $user = User::query()
                        ->lockForUpdate()
                        ->findOrFail($user->id);

                    abort_unless(
                        UserDelegation::canDelete(
                            $actor,
                            $user
                        ),
                        403,
                        'Anda tidak memiliki izin menghapus akun ini.'
                    );

                    abort_if(
                        $this->isLastSuperadmin($user),
                        422,
                        'Superadmin terakhir tidak dapat dihapus.'
                    );

                    $user->tokens()->delete();
                    $user->delete();
                }
            );

            return response()->json([
                'success' => true,
                'message' => 'User berhasil dihapus.',
                'data' => null,
            ]);
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) {
            throw $error;
        } catch (Throwable $error) {
            report($error);

            return response()->json([
                'success' => false,
                'message' => 'User gagal dihapus. Akun mungkin masih terhubung dengan data pengajuan.',
                'data' => null,
            ], 500);
        }
    }

    /**
     * Mengembalikan daftar permission, role,
     * permission turunan, dan permission bawaan setiap role.
     *
     * Hanya superadmin yang dapat mengakses endpoint ini karena
     * data digunakan pada form pengelolaan akun.
     */
    public function permissions(
        Request $request
    ): JsonResponse {
        if (
            !$this->canManageUsers(
                $request
            )
        ) {
            return $this->forbiddenResponse(
                'Hanya superadmin yang dapat melihat konfigurasi hak akses.'
            );
        }

        $actor = $request->user();

        $availablePermissions =
            UserDelegation::grantable($actor);

        $availableRoles = $actor->isSuperadmin()
            ? self::AVAILABLE_ROLES
            : array_values(array_diff(
                self::AVAILABLE_ROLES,
                ['superadmin']
            ));

        $defaultPermissions = [];

        foreach (
            self::AVAILABLE_ROLES
            as $role
        ) {
            $defaultPermissions[$role] =
                $actor->hasPermission(
                    'users.permissions.manage'
                )
                    ? array_values(array_intersect(
                        User::defaultPermissionsForRole($role),
                        $availablePermissions
                    ))
                    : [];
        }

        return response()->json([
            'success' => true,
            'message' => 'Daftar permission berhasil diambil.',
            'data' => [
                'available_roles' =>
                    $availableRoles,

                'available_permissions' =>
                    $availablePermissions,

                'implied_permissions' =>
                    User::IMPLIED_PERMISSIONS,

                'default_permissions' =>
                    $defaultPermissions,
            ],
        ]);
    }

    /**
     * Memeriksa izin melihat user.
     */
    private function canViewUsers(
        Request $request
    ): bool {
        $user = $request->user();

        if (!$user) {
            return false;
        }

        if (
            $user->isSuperadmin()
        ) {
            return true;
        }

        return $user->hasAnyPermission([
            'users.view',
            'users.manage',
        ]);
    }

    /**
     * Memastikan hanya superadmin yang dapat
     * membuat, mengubah, dan menghapus akun.
     */
    private function canManageUsers(
        Request $request
    ): bool {
        return $request->user()?->hasAnyPermission([
            'users.create',
            'users.update',
            'users.permissions.manage',
        ]) ?? false;
    }

    /*
     * Khusus pengguna dengan permission mengatur hak akses.
     * Endpoint ini tidak mengubah nama, role, unit,
     * email, username, maupun password.
     */

    private function updatePermissionsOnly(
        Request $request,
        User $user
    ): JsonResponse {

        abort_unless(
            $request->user()->hasPermission(
                'users.permissions.manage'
            ),
            403
        );

        $validated = $request->validate([
            'permissions' => [
                'present',
                'array',
            ],
            'permissions.*' => [
                'string',
                Rule::in(User::AVAILABLE_PERMISSIONS),
            ],
            'name' => ['prohibited'],
            'username' => ['prohibited'],
            'email' => ['prohibited'],
            'role' => ['prohibited'],
            'unit_id' => ['prohibited'],
            'password' => ['prohibited'],
            'password_confirmation' => ['prohibited'],
        ]);

        $updated = DB::transaction(
            function () use (
                $request,
                $user,
                $validated
            ): User {

                $actor = User::query()
                    ->lockForUpdate()
                    ->findOrFail($request->user()->id);

                $target = User::query()
                    ->lockForUpdate()
                    ->findOrFail($user->id);

                abort_unless(
                    UserDelegation::canTarget($actor, $target) &&
                    UserDelegation::canGrant(
                        $actor,
                        $validated['permissions']
                    ),
                    403,
                    'Perubahan hak akses melebihi kewenangan Anda.'
                );

                $permissions = User::normalizePermissions(
                    $validated['permissions'],
                    $target->role
                );

                if ($permissions !== $target->getPermissionList()) {

                    $target->update([
                        'permissions' => $permissions,
                    ]);

                    // Permission disinkronkan melalui heartbeat.
                    // Token perangkat tetap aktif.

                    SystemActionLog::record(
                        actor: $actor,
                        service: 'users',
                        action: 'permissions_updated',
                        targetId: (string) $target->id,
                        targetCode: '@'.$target->username
                    );
                }

                return $target;
            },
            3
        );

        return response()->json([
            'success' => true,
            'message' => 'Hak akses pengguna berhasil diperbarui.',
            'data' => $this->transformUser($updated),
        ]);
    }

    /**
     * Memeriksa apakah user merupakan satu-satunya superadmin.
     */
    private function isLastSuperadmin(
        User $user
    ): bool {
        if (
            $user->role !==
            'superadmin'
        ) {
            return false;
        }

        return User::query()
            ->where(
                'role',
                'superadmin'
            )
            ->count() <= 1;
    }

    /**
     * Response ketika tidak mempunyai akses.
     */
    private function forbiddenResponse(
        string $message
    ): JsonResponse {
        return response()->json([
            'success' => false,
            'message' => $message,
            'data' => null,
        ], 403);
    }

    /**
     * Format data user untuk response API.
     */
    private function transformUser(
        User $user,
        ?object $profile = null
    ): array {
        $profile ??= DB::table('account_profiles as p')
            ->leftJoin(
                'organizational_units as o',
                'o.id',
                '=',
                'p.unit_id'
            )
            ->where('p.user_id', $user->id)
            ->select([
                'p.unit_id',
                DB::raw('COALESCE(o.name, p.unit_name) as unit_name'),
            ])
            ->first();

        $actor = request()->user();

        return [
            'can_edit' =>
                $actor instanceof User &&
                UserDelegation::canEdit($actor, $user),

            'can_delete' =>
                $actor instanceof User &&
                UserDelegation::canDelete($actor, $user),

            'unit_id' => $profile->unit_id ?? null,
            'unit_name' => $profile?->unit_name ?? '',

            'id' =>
                $user->id,

            'name' =>
                $user->name,

            'username' =>
                $user->username,

            'email' =>
                $user->email,

            'role' =>
                $user->role,

            /*
             * Permission yang benar-benar tersimpan.
             * Berguna untuk menampilkan centang asli pada form.
             */
            'stored_permissions' =>
                $user->getStoredPermissionList(),

            /*
             * Permission efektif setelah implied permission diterapkan.
             */
            'permissions' =>
                $user->getPermissionList(),

            'is_superadmin' =>
                $user->isSuperadmin(),

            'created_at' =>
                $user->created_at,

            'updated_at' =>
                $user->updated_at,
        ];
    }
}