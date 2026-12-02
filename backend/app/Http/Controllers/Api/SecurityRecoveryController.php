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

    private function recoveryCodeHash(string $code): string
    {
        return hash('sha256', $code);
    }

    private function requireSuperadmin(Request $request): void
    {
        abort_unless(
            $request->user()?->role === 'superadmin',
            403,
            'Hanya Superadmin yang dapat memproses pemulihan akun.'
        );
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
    |
    | Token pemulihan disimpan pada browser secara otomatis.
    | Token tidak dikirim melalui response JSON.
    | JavaScript tidak dapat membaca cookie HttpOnly.
    |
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

    private function noRecoverySession(): JsonResponse
    {
        return response()->json([
            'success' => false,
            'message' =>
                'Sesi pemulihan tidak ditemukan atau telah berakhir. '
                . 'Silakan ajukan pemulihan kembali.',
            'data' => [
                'status' => 'no_session',
            ],
        ], 422)->header(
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
                'questions' => $this->questionOptions(),

                'configured' => filled(
                    $user->security_answer_hash
                ),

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
    | Pengguna memasukkan username, pertanyaan,
    | dan jawaban rahasia.
    |
    | Token hanya digunakan secara internal.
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

        $username = trim(
            $data['username']
        );

        $answer = $this->normalizeAnswer(
            $data['answer']
        );

        $token = bin2hex(
            random_bytes(32)
        );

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
            $attempts <= self::MAX_ATTEMPTS_PER_HOUR &&
            strlen($answer) <= 72
        ) {
            DB::transaction(function () use (
                $username,
                $data,
                $answer,
                $token
            ): void {
                $user = User::query()
                    ->where('username', $username)
                    ->lockForUpdate()
                    ->first();

                if (
                    !$user ||
                    !filled($user->security_answer_hash) ||
                    $user->security_question_id === null
                ) {
                    return;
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
                    return;
                }

                /*
                 * Batalkan permintaan sebelumnya agar
                 * hanya ada satu permintaan aktif.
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

                DB::table('account_recovery_requests')
                    ->insert([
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
            }, 3);
        }

        /*
         * Response tetap generik untuk mencegah
         * pengungkapan username atau jawaban yang valid.
         *
         * Token asli tidak dikembalikan dalam JSON.
         */

        return response()->json([
            'success' => true,

            'message' =>
                'Permintaan telah diterima untuk diperiksa. '
                . 'Hubungi Superadmin melalui saluran resmi '
                . 'untuk verifikasi identitas. '
                . 'Permintaan hanya diproses apabila '
                . 'data keamanan sesuai.',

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
    |
    | Tidak membutuhkan username atau kode tambahan.
    | Token dibaca dari cookie browser.
    |
    */

    public function status(Request $request): JsonResponse
    {
        $this->requireJson($request);

        $token = $this->getRecoveryToken(
            $request
        );

        if (!$token) {
            return $this->noRecoverySession();
        }

        $row = DB::table('account_recovery_requests')
            ->where(
                'recovery_code_hash',
                $this->recoveryCodeHash($token)
            )
            ->first();

        /*
         * Token yang tidak dikenal tetap mendapat
         * respons generik.
         */

        $status = 'pending';

        if ($row) {
            $isExpired =
                now()->greaterThanOrEqualTo(
                    $row->expires_at
                );

            $status = (
                $isExpired &&
                in_array(
                    $row->status,
                    ['pending', 'approved'],
                    true
                )
            )
                ? 'expired'
                : $row->status;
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

        if (
            in_array(
                $status,
                ['expired', 'completed', 'rejected'],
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
    |
    | Password hanya dapat diubah apabila:
    |
    | 1. Sesi pemulihan valid.
    | 2. Permintaan disetujui Superadmin.
    | 3. Permintaan belum kedaluwarsa.
    | 4. Permintaan belum pernah digunakan.
    |
    */

    public function reset(Request $request): JsonResponse
    {
        $this->requireJson($request);

        $token = $this->getRecoveryToken(
            $request
        );

        if (!$token) {
            return $this->noRecoverySession();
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

        $updated = DB::transaction(function () use (
            $data,
            $tokenHash
        ): bool {
            $initialRow = DB::table(
                'account_recovery_requests'
            )
                ->where(
                    'recovery_code_hash',
                    $tokenHash
                )
                ->first();

            if (!$initialRow) {
                return false;
            }

            $user = User::query()
                ->lockForUpdate()
                ->find($initialRow->user_id);

            if (!$user) {
                return false;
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
                (string) $row->user_id !== (string) $user->id ||
                $row->status !== 'approved' ||
                now()->greaterThanOrEqualTo(
                    $row->expires_at
                )
            ) {
                return false;
            }

            /*
             * Simpan password baru dalam bentuk hash.
             */

            $user->forceFill([
                'password' =>
                    Hash::make($data['password']),

                'remember_token' =>
                    Str::random(60),

            ])->save();

            /*
             * Cabut seluruh sesi login akun terkait.
             */

            $user->tokens()->delete();

            /*
             * Nonaktifkan token pemulihan email lama.
             */

            DB::table('password_reset_tokens')
                ->where('email', $user->email)
                ->delete();

            /*
             * Tandai permintaan sebagai selesai.
             */

            DB::table('account_recovery_requests')
                ->where('id', $row->id)
                ->update([
                    'status' => 'completed',
                    'completed_at' => now(),
                    'updated_at' => now(),
                ]);

            /*
             * Batalkan permintaan aktif lainnya.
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

            return true;

        }, 3);

        if (!$updated) {
            return response()->json([
                'success' => false,

                'message' =>
                    'Pemulihan belum disetujui, '
                    . 'sesi tidak valid, atau sudah kedaluwarsa.',

            ], 422)->header(
                'Cache-Control',
                'no-store'
            );
        }

        /*
         * Hapus cookie setelah reset berhasil.
         * Token tidak dapat digunakan kembali.
         */

        return response()->json([
            'success' => true,

            'message' =>
                'Password berhasil diubah. '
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
    | Daftar Permintaan Pemulihan
    |--------------------------------------------------------------------------
    |
    | Khusus Superadmin.
    | Token dan jawaban rahasia tidak ditampilkan.
    |
    */

    public function adminIndex(Request $request): JsonResponse
    {
        $this->requireSuperadmin($request);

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
                "CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END"
            )
            ->orderByDesc('r.created_at')
            ->limit(100)
            ->get()
            ->map(function ($record) {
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
        $this->requireSuperadmin($request);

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

            if (
                (int) $row->user_id ===
                (int) $request->user()->id
            ) {
                return 'self_review';
            }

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
                        'Superadmin tidak dapat menyetujui '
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
