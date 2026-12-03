<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Cookie;

class SecurityRecoveryController extends Controller
{
    private const QUESTIONS = [
        1 => 'Siapa nama guru favorit Anda saat sekolah dasar?',
        2 => 'Apa nama hewan peliharaan pertama Anda?',
        3 => 'Apa nama panggilan Anda semasa kecil?',
        4 => 'Apa judul buku yang paling berkesan bagi Anda?',
        5 => 'Apa makanan favorit Anda semasa kecil?',
        6 => 'Apa nama permainan favorit Anda semasa kecil?',
        7 => 'Siapa karakter fiksi favorit Anda?',
        8 => 'Apa nama sahabat pertama Anda saat sekolah?',
    ];

    private const RECOVERY_HOURS = 24;
    private const MAX_ATTEMPTS_PER_HOUR = 5;

    private const RECOVERY_COOKIE = 'humas_recovery_session';
    private const COOKIE_PATH = '/api/account/recovery';

    /*
    |--------------------------------------------------------------------------
    | Helper
    |--------------------------------------------------------------------------
    */

    private function questionOptions(): array
    {
        $questions = [];

        foreach (self::QUESTIONS as $id => $label) {
            $questions[] = [
                'id' => $id,
                'label' => $label,
            ];
        }

        return $questions;
    }

    private function normalizeAnswer(string $answer): string
    {
        $normalized = preg_replace(
            '/\s+/u',
            ' ',
            trim($answer)
        );

        return Str::lower(
            $normalized ?? trim($answer)
        );
    }

    private function recoveryCodeHash(string $token): string
    {
        return hash('sha256', $token);
    }

    private function requirePermission(
        Request $request,
        string $permission
    ): void {
        abort_unless(
            $request->user()?->hasPermission($permission),
            403,
            'Anda tidak memiliki izin mengakses pemulihan akun.'
        );
    }

    private function canReviewTarget(
        User $actor,
        User $target
    ): bool {

        if (
            !$actor->isSuperadmin() &&
            !\App\Services\UserDelegation::canTarget(
                $actor,
                $target
            )
        ) {
            return false;
        }

        if (
            (int) $actor->id ===
            (int) $target->id
        ) {
            return false;
        }

        if (!$actor->hasPermission(
            'users.recovery.process'
        )) {
            return false;
        }

        if ($actor->role === 'superadmin') {
            return true;
        }

        if ($target->role === 'superadmin') {
            return false;
        }

        if ($target->hasPermission(
            'users.recovery.process'
        )) {
            return false;
        }

        return empty(array_diff(
            $target->getPermissionList(),
            $actor->getPermissionList()
        ));
    }

    private function requireJson(Request $request): void
    {
        abort_unless(
            $request->isJson(),
            415,
            'Permintaan harus menggunakan format JSON.'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | Recovery Cookie
    |--------------------------------------------------------------------------
    */

    private function useSecureCookie(Request $request): bool
    {
        return $request->isSecure()
            || app()->environment('production');
    }

    private function createRecoveryCookie(
        Request $request,
        string $token
    ): Cookie {
        return cookie(
            self::RECOVERY_COOKIE,
            $token,
            self::RECOVERY_HOURS * 60,
            self::COOKIE_PATH,
            null,
            $this->useSecureCookie($request),
            true,
            false,
            'lax'
        );
    }

    private function clearRecoveryCookie(
        Request $request
    ): Cookie {
        return cookie(
            self::RECOVERY_COOKIE,
            '',
            -1,
            self::COOKIE_PATH,
            null,
            $this->useSecureCookie($request),
            true,
            false,
            'lax'
        );
    }

    private function getRecoveryToken(
        Request $request
    ): ?string {
        $token = $request->cookie(
            self::RECOVERY_COOKIE
        );

        if (!is_string($token)) {
            return null;
        }

        if (!preg_match('/^[a-f0-9]{64}$/D', $token)) {
            return null;
        }

        return $token;
    }

    private function noRecoverySession(
        Request $request
    ): JsonResponse {
        return response()->json([
            'success' => false,

            'message' =>
                'Sesi pemulihan tidak ditemukan atau telah berakhir. '
                . 'Silakan ajukan pemulihan kembali.',

            'data' => [
                'status' => 'no_session',
            ],

        ], 422)
            ->withCookie(
                $this->clearRecoveryCookie($request)
            )
            ->header(
                'Cache-Control',
                'no-store'
            );
    }

    /*
    |--------------------------------------------------------------------------
    | Pengaturan Pertanyaan Keamanan
    |--------------------------------------------------------------------------
    */

    public function settings(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'success' => true,

            'data' => [
                'questions' =>
                    $this->questionOptions(),

                'configured' =>
                    filled($user->security_answer_hash),

                'question_id' =>
                    $user->security_question_id,

                'configured_at' =>
                    $user->security_question_set_at,
            ],

        ])->header(
            'Cache-Control',
            'no-store'
        );
    }

    public function saveQuestion(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => [
                'required',
                'string',
                'max:255',
            ],

            'question_id' => [
                'required',
                'integer',
                'in:1,2,3,4,5,6,7,8',
            ],

            'answer' => [
                'required',
                'string',
                'min:8',
                'max:200',
            ],
        ]);

        $answer = $this->normalizeAnswer(
            $data['answer']
        );

        if (
            mb_strlen($answer) < 8 ||
            strlen($answer) > 72
        ) {
            throw ValidationException::withMessages([
                'answer' => [
                    'Jawaban rahasia minimal 8 karakter '
                    . 'dan maksimal 72 byte setelah normalisasi.',
                ],
            ]);
        }

        DB::transaction(function () use (
            $request,
            $data,
            $answer
        ): void {

            $user = User::query()
                ->lockForUpdate()
                ->findOrFail($request->user()->id);

            if (
                !Hash::check(
                    $data['current_password'],
                    $user->password
                )
            ) {
                throw ValidationException::withMessages([
                    'current_password' => [
                        'Password akun saat ini tidak sesuai.',
                    ],
                ]);
            }

            $user->forceFill([
                'security_question_id' =>
                    (int) $data['question_id'],

                'security_answer_hash' =>
                    Hash::make($answer),

                'security_question_set_at' =>
                    now(),

            ])->save();

            DB::table('account_recovery_requests')
                ->where('user_id', $user->id)
                ->whereIn(
                    'status',
                    ['pending', 'approved']
                )
                ->update([
                    'status' => 'rejected',

                    'review_note' =>
                        'Dibatalkan karena pertanyaan keamanan diubah.',

                    'reviewed_at' => now(),
                    'updated_at' => now(),
                ]);

        }, 3);

        return response()->json([
            'success' => true,

            'message' =>
                'Pertanyaan keamanan berhasil disimpan.',
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | Pengajuan Pemulihan Password
    |--------------------------------------------------------------------------
    |
    | Cookie hanya diberikan apabila pengajuan
    | benar-benar berhasil masuk ke database.
    |
    */

    public function submit(Request $request): JsonResponse
    {
        $this->requireJson($request);

        $data = $request->validate([
            'username' => [
                'required',
                'string',
                'max:100',
            ],

            'question_id' => [
                'required',
                'integer',
                'in:1,2,3,4,5,6,7,8',
            ],

            'answer' => [
                'required',
                'string',
                'max:200',
            ],
        ]);

        $username = trim($data['username']);

        $answer = $this->normalizeAnswer(
            $data['answer']
        );

        /*
        |--------------------------------------------------------------------------
        | Pembatasan Percobaan
        |--------------------------------------------------------------------------
        */

        $rateKey = 'recovery:attempts:' .
            hash(
                'sha256',
                Str::lower($username)
            );

        Cache::add(
            $rateKey,
            0,
            now()->addHour()
        );

        $attempts = Cache::increment(
            $rateKey
        );

        if (
            $attempts > self::MAX_ATTEMPTS_PER_HOUR
        ) {
            return response()->json([
                'success' => false,

                'message' =>
                    'Batas percobaan pemulihan telah tercapai. '
                    . 'Silakan coba kembali setelah batas waktu berakhir.',

                'data' => null,

            ], 429)->header(
                'Cache-Control',
                'no-store'
            );
        }

        /*
        |--------------------------------------------------------------------------
        | Validasi dan Penyimpanan Pengajuan
        |--------------------------------------------------------------------------
        */

        $token = bin2hex(
            random_bytes(32)
        );

        $created = DB::transaction(function () use (
            $username,
            $data,
            $answer,
            $token
        ): bool {

            $user = User::query()
                ->where('username', $username)
                ->lockForUpdate()
                ->first();

            if (
                !$user ||
                !filled($user->security_answer_hash) ||
                $user->security_question_id === null ||
                strlen($answer) > 72
            ) {
                return false;
            }

            $questionMatches =
                (int) $user->security_question_id ===
                (int) $data['question_id'];

            $answerMatches = Hash::check(
                $answer,
                $user->security_answer_hash
            );

            if (
                !$questionMatches ||
                !$answerMatches
            ) {
                return false;
            }

            /*
             * Batalkan permintaan lama hanya
             * setelah data keamanan dinyatakan valid.
             */

            DB::table('account_recovery_requests')
                ->where('user_id', $user->id)
                ->whereIn(
                    'status',
                    ['pending', 'approved']
                )
                ->update([
                    'status' => 'rejected',

                    'review_note' =>
                        'Digantikan permintaan pemulihan baru.',

                    'reviewed_at' => now(),
                    'updated_at' => now(),
                ]);

            $inserted = DB::table(
                'account_recovery_requests'
            )->insert([
                'id' => (string) Str::uuid(),

                'user_id' => $user->id,

                'recovery_code_hash' =>
                    $this->recoveryCodeHash($token),

                'status' => 'pending',

                'expires_at' =>
                    now()->addHours(
                        self::RECOVERY_HOURS
                    ),

                'created_at' => now(),
                'updated_at' => now(),
            ]);

            if (!$inserted) {
                throw new \RuntimeException(
                    'Gagal menyimpan permintaan pemulihan.'
                );
            }

            return true;

        }, 3);

        /*
        |--------------------------------------------------------------------------
        | Pengajuan Tidak Valid
        |--------------------------------------------------------------------------
        |
        | Jangan membuat cookie palsu.
        | Jangan memberikan status pending.
        | Jangan menjelaskan field mana yang salah.
        |
        */

        if (!$created) {
            return response()->json([
                'success' => false,

                'message' =>
                    'Pemulihan tidak dapat diajukan. '
                    . 'Periksa kembali data keamanan Anda '
                    . 'atau hubungi pengelola akun.',

                'data' => null,

            ], 422)->header(
                'Cache-Control',
                'no-store'
            );
        }

        /*
        |--------------------------------------------------------------------------
        | Pengajuan Berhasil
        |--------------------------------------------------------------------------
        |
        | Pengajuan telah disimpan dan dapat
        | dilihat oleh Superadmin.
        |
        */

        return response()->json([
            'success' => true,

            'message' =>
                'Pengajuan pemulihan berhasil dikirim. '
                . 'Silakan menunggu persetujuan Superadmin.',

            'data' => [
                'status' => 'pending',
            ],

        ])->withCookie(
            $this->createRecoveryCookie(
                $request,
                $token
            )
        )->header(
            'Cache-Control',
            'no-store'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | Pemeriksaan Status Pemulihan
    |--------------------------------------------------------------------------
    */

    public function status(Request $request): JsonResponse
    {
        $this->requireJson($request);

        $token = $this->getRecoveryToken(
            $request
        );

        if (!$token) {
            return $this->noRecoverySession(
                $request
            );
        }

        $row = DB::table('account_recovery_requests')
            ->where(
                'recovery_code_hash',
                $this->recoveryCodeHash($token)
            )
            ->first();

        /*
         * PERBAIKAN UTAMA:
         *
         * Jika token tidak ditemukan di database,
         * jangan mengembalikan status pending.
         */

        if (!$row) {
            return $this->noRecoverySession(
                $request
            );
        }

        $status = $row->status;

        if (
            in_array(
                $status,
                ['pending', 'approved'],
                true
            ) &&
            now()->greaterThanOrEqualTo(
                $row->expires_at
            )
        ) {
            $status = 'expired';
        }

        if (
            !in_array(
                $status,
                [
                    'pending',
                    'approved',
                    'rejected',
                    'expired',
                    'completed',
                ],
                true
            )
        ) {
            return $this->noRecoverySession(
                $request
            );
        }

        $response = response()->json([
            'success' => true,

            'data' => [
                'status' => $status,
            ],

        ])->header(
            'Cache-Control',
            'no-store'
        );

        /*
         * Bersihkan cookie jika pemulihan
         * sudah tidak dapat dilanjutkan.
         */

        if (
            in_array(
                $status,
                ['expired', 'rejected', 'completed'],
                true
            )
        ) {
            $response->withCookie(
                $this->clearRecoveryCookie($request)
            );
        }

        return $response;
    }

    /*
    |--------------------------------------------------------------------------
    | Reset Password
    |--------------------------------------------------------------------------
    */

    public function reset(Request $request): JsonResponse
    {
        $this->requireJson($request);

        $token = $this->getRecoveryToken(
            $request
        );

        if (!$token) {
            return $this->noRecoverySession(
                $request
            );
        }

        $data = $request->validate([
            'password' => [
                'required',
                'string',
                'max:72',
                'confirmed',

                Password::min(8)
                    ->mixedCase()
                    ->numbers(),
            ],

            'password_confirmation' => [
                'required',
                'string',
            ],
        ]);

        if (strlen($data['password']) > 72) {
            throw ValidationException::withMessages([
                'password' => [
                    'Password maksimal 72 byte.',
                ],
            ]);
        }

        $tokenHash = $this->recoveryCodeHash(
            $token
        );

        $result = DB::transaction(function () use (
            $data,
            $tokenHash
        ): string {

            $initialRow = DB::table(
                'account_recovery_requests'
            )
                ->where(
                    'recovery_code_hash',
                    $tokenHash
                )
                ->first();

            if (!$initialRow) {
                return 'no_session';
            }

            /*
             * Kunci user terlebih dahulu agar
             * konsisten dengan proses pengajuan.
             */

            $user = User::query()
                ->lockForUpdate()
                ->find($initialRow->user_id);

            if (!$user) {
                return 'no_session';
            }

            $row = DB::table(
                'account_recovery_requests'
            )
                ->where(
                    'recovery_code_hash',
                    $tokenHash
                )
                ->lockForUpdate()
                ->first();

            if (
                !$row ||
                (string) $row->user_id !==
                    (string) $user->id
            ) {
                return 'no_session';
            }

            if (
                now()->greaterThanOrEqualTo(
                    $row->expires_at
                )
            ) {
                return 'expired';
            }

            if ($row->status === 'pending') {
                return 'pending';
            }

            if ($row->status !== 'approved') {
                return 'no_session';
            }

            $reviewer = User::query()
                ->find($row->reviewed_by);

            if (!$reviewer) {
                return 'no_session';
            }

            if (
                !$reviewer->isSuperadmin() &&
                !$this->canReviewTarget(
                    $reviewer,
                    $user
                )
            ) {
                return 'no_session';
            }

            /*
             * Simpan password baru.
             */

            $user->forceFill([
                'password' =>
                    Hash::make($data['password']),

                'remember_token' =>
                    Str::random(60),

            ])->save();

            /*
             * Cabut semua token login lama.
             */

            $user->tokens()->delete();

            /*
             * Nonaktifkan token reset email lama.
             */

            DB::table('password_reset_tokens')
                ->where('email', $user->email)
                ->delete();

            /*
             * Tandai pemulihan sebagai selesai.
             */

            DB::table('account_recovery_requests')
                ->where('id', $row->id)
                ->update([
                    'status' => 'completed',
                    'completed_at' => now(),
                    'updated_at' => now(),
                ]);

            /*
             * Batalkan pengajuan aktif lainnya.
             */

            DB::table('account_recovery_requests')
                ->where('user_id', $user->id)
                ->where('id', '!=', $row->id)
                ->whereIn(
                    'status',
                    ['pending', 'approved']
                )
                ->update([
                    'status' => 'rejected',

                    'review_note' =>
                        'Dibatalkan setelah password diperbarui.',

                    'reviewed_at' => now(),
                    'updated_at' => now(),
                ]);

            return 'success';

        }, 3);

        if (
            in_array(
                $result,
                ['no_session', 'expired'],
                true
            )
        ) {
            return $this->noRecoverySession(
                $request
            );
        }

        if ($result !== 'success') {
            return response()->json([
                'success' => false,

                'message' =>
                    'Permintaan pemulihan belum disetujui Superadmin.',

                'data' => [
                    'status' => 'pending',
                ],

            ], 422)->header(
                'Cache-Control',
                'no-store'
            );
        }

        return response()->json([
            'success' => true,

            'message' =>
                'Password berhasil diperbarui. '
                . 'Silakan login menggunakan password baru.',

            'data' => [
                'status' => 'completed',
            ],

        ])->withCookie(
            $this->clearRecoveryCookie($request)
        )->header(
            'Cache-Control',
            'no-store'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | Daftar Permintaan Pemulihan - Superadmin
    |--------------------------------------------------------------------------
    */

    public function adminIndex(Request $request): JsonResponse
    {
        $this->requirePermission(
            $request,
            'users.recovery.view'
        );

        $records = DB::table(
            'account_recovery_requests as r'
        )
            ->join(
                'users as u',
                'u.id',
                '=',
                'r.user_id'
            )
            ->leftJoin(
                'users as reviewer',
                'reviewer.id',
                '=',
                'r.reviewed_by'
            )
            ->select([
                'r.id',
                'r.status',
                'r.created_at',
                'r.expires_at',
                'r.reviewed_at',
                'r.completed_at',
                'r.review_note',

                'u.id as user_id',
                'u.name',
                'u.username',
                'u.role',

                'reviewer.name as reviewed_by_name',
            ])
            ->orderByRaw(
                "CASE
                    WHEN r.status = 'pending'
                    AND r.expires_at > ?
                    THEN 0
                    ELSE 1
                END",
                [now()]
            )
            ->when(
                $request->user()->role !== 'superadmin',
                fn ($query) =>
                    $query->where(
                        'u.role',
                        '<>',
                        'superadmin'
                    )
            )
            ->orderByDesc('r.created_at')
            ->limit(100)
            ->get();

        $targets = User::query()
            ->whereIn(
                'id',
                $records->pluck('user_id')
            )
            ->get([
                'id',
                'role',
                'permissions',
            ])
            ->keyBy('id');

        $records = $records->map(
            function ($record) use ($request, $targets) {

                $target = $targets->get($record->user_id);

                $record->can_process =
                    $target instanceof User &&
                    $this->canReviewTarget(
                        $request->user(),
                        $target
                    );

                if (
                    in_array(
                        $record->status,
                        ['pending', 'approved'],
                        true
                    ) &&
                    now()->greaterThanOrEqualTo(
                        $record->expires_at
                    )
                ) {
                    $record->status = 'expired';
                }

                return $record;
            });

        return response()->json([
            'success' => true,

            'data' => $records,

        ])->header(
            'Cache-Control',
            'no-store'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | Persetujuan atau Penolakan Pemulihan
    |--------------------------------------------------------------------------
    */

    public function decide(
        Request $request,
        string $id
    ): JsonResponse {

        $this->requirePermission(
            $request,
            'users.recovery.process'
        );

        $data = $request->validate([
            'action' => [
                'required',
                'in:approve,reject',
            ],

            'identity_verified' => [
                'nullable',
                'boolean',
            ],

            'note' => [
                'required',
                'string',
                'min:15',
                'max:2000',
            ],
        ]);

        if (
            $data['action'] === 'approve' &&
            !$request->boolean('identity_verified')
        ) {
            throw ValidationException::withMessages([
                'identity_verified' => [
                    'Identitas pemohon harus diverifikasi '
                    . 'sebelum disetujui.',
                ],
            ]);
        }

        $result = DB::transaction(function () use (
            $request,
            $id,
            $data
        ): string {

            $row = DB::table(
                'account_recovery_requests'
            )
                ->where('id', $id)
                ->lockForUpdate()
                ->first();

            if (
                !$row ||
                $row->status !== 'pending'
            ) {
                return 'not_pending';
            }

            if (
                now()->greaterThanOrEqualTo(
                    $row->expires_at
                )
            ) {
                return 'expired';
            }

            /*
             * Superadmin tidak boleh menyetujui
             * permintaan akunnya sendiri.
             */

            if (
                (int) $row->user_id ===
                (int) $request->user()->id
            ) {
                return 'self_review';
            }

            $target = User::query()
                ->lockForUpdate()
                ->findOrFail($row->user_id);

            abort_unless(
                $this->canReviewTarget(
                    $request->user(),
                    $target
                ),
                403,
                'Anda tidak memiliki kewenangan memproses pemulihan akun ini.'
            );

            DB::table('account_recovery_requests')
                ->where('id', $id)
                ->update([
                    'status' =>
                        $data['action'] === 'approve'
                            ? 'approved'
                            : 'rejected',

                    'reviewed_by' =>
                        $request->user()->id,

                    'review_note' =>
                        trim($data['note']),

                    'reviewed_at' => now(),
                    'updated_at' => now(),
                ]);

            return 'success';

        }, 3);

        if ($result !== 'success') {
            return response()->json([
                'success' => false,

                'message' => match ($result) {

                    'self_review' =>
                        'Pengguna tidak dapat menyetujui '
                        . 'pemulihan akunnya sendiri.',

                    'expired' =>
                        'Permintaan sudah kedaluwarsa.',

                    default =>
                        'Permintaan sudah diproses '
                        . 'atau tidak ditemukan.',
                },

            ], 422);
        }

        return response()->json([
            'success' => true,

            'message' =>
                $data['action'] === 'approve'

                    ? 'Permintaan disetujui. Pengguna dapat '
                        . 'membuat password baru melalui '
                        . 'browser yang digunakan saat pengajuan.'

                    : 'Permintaan pemulihan ditolak.',
        ]);
    }
}
