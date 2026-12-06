<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HumasServiceRequest;
use App\Models\HumasResultRevision;
use App\Models\User;
use App\Services\HumasResultReport;
use App\Services\SystemActionLog;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

class HumasResultRevisionController extends Controller
{
    private function canRequest(
        User $actor,
        HumasServiceRequest $record
    ): bool {
        return
            (int) $record->user_id === (int) $actor->id &&
            $actor->hasPermission('request.history.view');
    }

    private function canView(
        User $actor,
        HumasServiceRequest $record
    ): bool {
        return
            $this->canRequest($actor, $record) ||
            $actor->hasPermission('approval.humas.view') ||
            $actor->hasPermission('approval.humas.process');
    }

    private function canResolve(User $actor): bool
    {
        return $actor->hasPermission(
            'approval.humas.process'
        );
    }

    private function revisions(int $id)
    {
        return HumasResultRevision::query()
            ->where(
                'humas_service_request_id',
                $id
            );
    }

    private function report(
        HumasServiceRequest $record
    ): array {
        $record->load('resultRevisions');

        return HumasResultReport::data($record);
    }

    private function formatRevision(
        HumasResultRevision $row
    ): array {
        return [
            'id' => $row->id,

            'revision_number' =>
                $row->revision_number,

            'revision_note' =>
                $row->revision_note,

            'requested_at' =>
                $row->requested_at?->toISOString(),

            'resolved_at' =>
                $row->resolved_at?->toISOString(),

            'requested_by_name' =>
                $row->requester?->name,

            'resolved_by_name' =>
                $row->resolver?->name,

            'previous_result_link' =>
                $row->previous_result_link,

            'previous_result_note' =>
                $row->previous_result_note,

            'previous_result_file_name' =>
                $row->previous_result_file_name,

            'has_previous_file' =>
                !empty($row->previous_result_file_path),

            'result_link' =>
                $row->result_link,

            'result_note' =>
                $row->result_note,

            'result_file_name' =>
                $row->result_file_name,

            'has_result_file' =>
                !empty($row->result_file_path),

            'status' =>
                $row->resolved_at
                    ? 'completed'
                    : 'pending',
        ];
    }

    /*
    |--------------------------------------------------------------------------
    | REVISION HISTORY
    |--------------------------------------------------------------------------
    */

    public function index(
        Request $request,
        int $id
    ): JsonResponse {
        $actor = $request->user();

        abort_unless(
            $actor instanceof User,
            401
        );

        $record = HumasServiceRequest::findOrFail($id);

        abort_unless(
            $this->canView($actor, $record),
            403
        );

        $report = $this->report($record);

        $pending =
            $report['has_pending_result_revision'];

        $pendingRevision = $record->resultRevisions
            ->whereNull('resolved_at')
            ->sortByDesc('revision_number')
            ->first();

        $rows = $this->revisions($id)
            ->with([
                'requester:id,name',
                'resolver:id,name',
            ])
            ->orderByDesc('revision_number')
            ->paginate(20);

        $rows->through(
            fn ($row) => $this->formatRevision($row)
        );

        return response()->json([
            'success' => true,

            'data' => [
                'status' =>
                    $report['workflow_status'],

                'workflow_status' =>
                    $report['workflow_status'],

                'pending' => $pending,

                'has_pending_result_revision' =>
                    $pending,

                'pending_revision_id' =>
                    $pendingRevision?->id,

                'initial_result_at' =>
                    $report['initial_result_at'],

                'completed_at' =>
                    $report['completed_at'],

                'result_revision_count' =>
                    $report['result_revision_count'],

                'can_request' =>
                    $this->canRequest($actor, $record) &&
                    $report['workflow_status'] === 'completed' &&
                    !$pending &&
                    (
                        !empty($record->result_link) ||
                        !empty($record->result_file_path)
                    ),

                'can_resolve' =>
                    $this->canResolve($actor) &&
                    $report['workflow_status'] === 'result_revision' &&
                    $pending,

                'revisions' => $rows,
            ],
        ])->header(
            'Cache-Control',
            'private, no-store'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | USER REQUESTS RESULT REVISION
    |--------------------------------------------------------------------------
    */

    public function store(
        Request $request,
        int $id
    ): JsonResponse {
        $actor = $request->user();

        abort_unless(
            $actor instanceof User,
            401
        );

        $record = HumasServiceRequest::findOrFail($id);

        abort_unless(
            $this->canRequest($actor, $record),
            403,
            'Hanya pemilik pengajuan yang dapat meminta revisi hasil.'
        );

        $validated = $request->validate([
            'revision_note' => [
                'required',
                'string',
                'max:3000',
            ],
        ], [
            'revision_note.required' =>
                'Catatan revisi wajib diisi.',

            'revision_note.max' =>
                'Catatan revisi maksimal 3000 karakter.',
        ]);

        $note = trim($validated['revision_note']);

        if ($note === '') {
            throw ValidationException::withMessages([
                'revision_note' =>
                    'Catatan revisi wajib diisi.',
            ]);
        }

        $result = DB::transaction(
            function () use ($id, $actor, $note) {

                $record = HumasServiceRequest::query()
                    ->lockForUpdate()
                    ->findOrFail($id);

                abort_unless(
                    $this->canRequest($actor, $record),
                    403
                );

                abort_unless(
                    $record->status === 'completed',
                    422,
                    'Hasil pekerjaan belum tersedia.'
                );

                abort_unless(
                    $record->result_link ||
                    $record->result_file_path,
                    422,
                    'Tidak ada hasil pekerjaan untuk direvisi.'
                );

                $query = $this->revisions($id);

                /*
                 * Prevent duplicate pending revisions.
                 */

                abort_if(
                    (clone $query)
                        ->whereNull('resolved_at')
                        ->exists(),
                    409,
                    'Permintaan revisi sebelumnya masih diproses.'
                );

                /*
                 * Obtain the previous completed revision.
                 */

                $previous = (clone $query)
                    ->whereNotNull('resolved_at')
                    ->orderByDesc('revision_number')
                    ->first();

                $number =
                    (int) (clone $query)->max(
                        'revision_number'
                    ) + 1;

                /*
                 * Preserve the previous result.
                 */

                $row = HumasResultRevision::create([
                    'humas_service_request_id' =>
                        $record->id,

                    'revision_number' =>
                        $number,

                    'requested_by' =>
                        $actor->id,

                    'revision_note' =>
                        $note,

                    'previous_result_link' =>
                        $record->result_link,

                    'previous_result_note' =>
                        $record->result_note,

                    'previous_result_file_path' =>
                        $previous
                            ? $previous->result_file_path
                            : $record->result_file_path,

                    'previous_result_file_name' =>
                        $previous
                            ? $previous->result_file_name
                            : $record->result_file_name,

                    'requested_at' =>
                        now(),
                ]);

                /*
                 * Update activity timestamp without
                 * changing the original approval or
                 * initial result completion timestamp.
                 */

                $record->touch();

                /*
                 * Activity history.
                 */

                SystemActionLog::record(
                    actor: $actor,
                    service: 'humas',
                    action: 'result_revision_requested',
                    targetId: (string) $record->id,
                    targetCode: $record->service_code
                );

                $report = $this->report($record);

                return [
                    'id' => $row->id,

                    'revision_number' =>
                        $row->revision_number,

                    'status' =>
                        $report['workflow_status'],

                    'workflow_status' =>
                        $report['workflow_status'],

                    'has_pending_result_revision' =>
                        $report['has_pending_result_revision'],

                    'requested_at' =>
                        $row->requested_at?->toISOString(),

                    'completed_at' =>
                        $report['completed_at'],

                    'result_revision_count' =>
                        $report['result_revision_count'],
                ];
            },
            3
        );

        return response()->json([
            'success' => true,

            'message' =>
                'Permintaan revisi hasil berhasil dikirim.',

            'data' => $result,
        ], 201);
    }

    /*
    |--------------------------------------------------------------------------
    | ADMIN SUBMITS REVISED RESULT
    |--------------------------------------------------------------------------
    */

    public function resolve(
        Request $request,
        int $id,
        int $revisionId
    ): JsonResponse {
        $actor = $request->user();

        abort_unless(
            $actor instanceof User &&
            $this->canResolve($actor),
            403
        );

        $record = HumasServiceRequest::findOrFail($id);

        abort_unless(
            $record->status === 'completed',
            422,
            'Pengajuan belum memiliki hasil pekerjaan.'
        );

        abort_unless(
            $this->revisions($id)
                ->whereKey($revisionId)
                ->whereNull('resolved_at')
                ->exists(),
            409,
            'Revisi tidak tersedia atau sudah diselesaikan.'
        );

        $validated = $request->validate([
            'result_link' => [
                'required',
                'url:http,https',
                'max:2000',
            ],

            'result_note' => [
                'nullable',
                'string',
                'max:3000',
            ],

            'result_file' => [
                'nullable',
                'file',
                'mimes:pdf,doc,docx,jpg,jpeg,png,zip',
                'max:5120',
            ],
        ], [
            'result_link.required' =>
                'Link hasil revisi wajib diisi.',

            'result_link.url' =>
                'Link hasil harus berupa URL yang valid.',

            'result_file.max' =>
                'Ukuran file maksimal 5 MB.',

            'result_file.mimes' =>
                'Format file hasil tidak didukung.',

            'result_note.max' =>
                'Catatan hasil maksimal 3000 karakter.',
        ]);

        $file = $request->file('result_file');

        $path = null;

        try {

            /*
             * Store new revision files privately.
             */

            if ($file) {

                $path = $file->store(
                    'humas-result-revisions',
                    'local'
                );

                if (!$path) {
                    throw new \RuntimeException(
                        'File hasil revisi gagal disimpan.'
                    );
                }
            }

            $result = DB::transaction(
                function () use (
                    $actor,
                    $id,
                    $revisionId,
                    $validated,
                    $file,
                    $path
                ) {

                    $record = HumasServiceRequest::query()
                        ->lockForUpdate()
                        ->findOrFail($id);

                    $row = $this->revisions($id)
                        ->whereKey($revisionId)
                        ->lockForUpdate()
                        ->firstOrFail();

                    abort_unless(
                        $record->status === 'completed' &&
                        $row->resolved_at === null,
                        409,
                        'Revisi sudah diproses. Muat ulang halaman.'
                    );

                    $link = trim(
                        $validated['result_link']
                    );

                    $note = trim(
                        $validated['result_note'] ?? ''
                    );

                    $resolvedAt = now();

                    /*
                     * Save revision result.
                     */

                    $row->update([
                        'resolved_by' =>
                            $actor->id,

                        'result_link' =>
                            $link,

                        'result_note' =>
                            $note !== '' ? $note : null,

                        'result_file_path' =>
                            $path,

                        'result_file_name' =>
                            $file
                                ? mb_substr(
                                    $file->getClientOriginalName(),
                                    0,
                                    255
                                )
                                : null,

                        'resolved_at' =>
                            $resolvedAt,
                    ]);

                    /*
                     * Update the latest result.
                     *
                     * Original completed_at remains
                     * the initial result timestamp.
                     *
                     * The actual completion timestamp
                     * is calculated by HumasResultReport.
                     *
                     * Private revision attachments remain
                     * accessible through the revision
                     * download endpoint.
                     */

                    $record->update([
                        'result_link' =>
                            $link,

                        'result_note' =>
                            $note !== '' ? $note : null,

                        'result_file_path' =>
                            null,

                        'result_file_name' =>
                            null,

                        'result_file_mime' =>
                            null,
                    ]);

                    /*
                     * Activity history.
                     */

                    SystemActionLog::record(
                        actor: $actor,
                        service: 'humas',
                        action: 'result_revision_completed',
                        targetId: (string) $record->id,
                        targetCode: $record->service_code
                    );

                    $report = $this->report($record);

                    return [
                        'id' =>
                            $row->id,

                        'revision_number' =>
                            $row->revision_number,

                        'status' =>
                            $report['workflow_status'],

                        'workflow_status' =>
                            $report['workflow_status'],

                        'has_pending_result_revision' =>
                            $report['has_pending_result_revision'],

                        'initial_result_at' =>
                            $report['initial_result_at'],

                        'completed_at' =>
                            $report['completed_at'],

                        'result_link' =>
                            $link,

                        'resolved_at' =>
                            $resolvedAt->toISOString(),

                        'result_revision_count' =>
                            $report['result_revision_count'],
                    ];
                },
                3
            );

        } catch (Throwable $error) {

            /*
             * Delete newly uploaded file if the
             * database transaction fails.
             */

            if ($path) {
                Storage::disk('local')->delete($path);
            }

            throw $error;
        }

        return response()->json([
            'success' => true,

            'message' =>
                'Hasil revisi berhasil dikirim kepada pemohon.',

            'data' => $result,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | PROTECTED FILE DOWNLOAD
    |--------------------------------------------------------------------------
    */

    public function download(
        Request $request,
        int $id,
        int $revisionId,
        string $version
    ) {
        $actor = $request->user();

        abort_unless(
            $actor instanceof User,
            401
        );

        $record = HumasServiceRequest::findOrFail($id);

        abort_unless(
            $this->canView($actor, $record),
            403
        );

        $row = $this->revisions($id)
            ->whereKey($revisionId)
            ->firstOrFail();

        if ($version === 'previous') {

            $path =
                $row->previous_result_file_path;

            $name =
                $row->previous_result_file_name;

            $disk = str_starts_with(
                (string) $path,
                'humas-result-revisions/'
            )
                ? 'local'
                : 'public';

        } elseif ($version === 'result') {

            $path =
                $row->result_file_path;

            $name =
                $row->result_file_name;

            $disk = 'local';

        } else {

            abort(404);
        }

        abort_unless(
            $path &&
            Storage::disk($disk)->exists($path),
            404,
            'File hasil tidak ditemukan.'
        );

        $name = basename(
            str_replace(
                '\\',
                '/',
                $name ?: 'hasil-humas'
            )
        );

        $name = preg_replace(
            '/[\x00-\x1F\x7F]/',
            '',
            $name
        ) ?: 'hasil-humas';

        return Storage::disk($disk)->download(
            $path,
            $name,
            [
                'Cache-Control' =>
                    'private, no-store',

                'X-Content-Type-Options' =>
                    'nosniff',
            ]
        );
    }
}
