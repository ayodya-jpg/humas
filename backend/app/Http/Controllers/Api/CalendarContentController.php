<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CalendarContent;
use App\Services\CalendarSpan;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CalendarContentController extends Controller
{
    private function authorizeAction(Request $request, string $permission): void
    {
        abort_unless($request->user()?->hasPermission($permission), 403);
    }
    public function index(Request $request)
    {
        $this->authorizeAction($request, 'schedule.content.view');
        $dates = $request->validate([
            'start' => ['required','date_format:Y-m-d'],
            'end' => ['required','date_format:Y-m-d','after_or_equal:start'],
        ]);
        $rows = CalendarSpan::filter(CalendarContent::query()->tap(fn($q)=>app(\App\Services\CalendarActivityPrivacy::class)->scope($q,'content',$request->user())), $dates['start'], $dates['end'])
            ->orderBy('event_date')->orderBy('id')->get();
        return response()->json(['data' => $rows->map(fn ($row) => $this->event($row))])
            ->header('Cache-Control', 'private, no-store');
    }
    public function show(Request $request, int $id)
    {
        $this->authorizeAction($request, 'schedule.content.view');

        $row = CalendarContent::findOrFail($id);

        abort_unless(
            app(\App\Services\CalendarActivityPrivacy::class)
                ->canRead('content', $row, $request->user()),
            404
        );

        return response()->json([
            'data' => $row,
        ])->header('Cache-Control', 'private, no-store');
    }
    private function payload(Request $request): array
    {
        $data = $request->validate([
            'title' => ['required','string','max:255'],
            'event_date' => ['required','date_format:Y-m-d'],
            'event_end_date' => ['required','date_format:Y-m-d','after_or_equal:event_date'],
            'all_day' => ['required','boolean'],
            'start_time' => ['nullable','date_format:H:i'],
            'end_time' => ['nullable','date_format:H:i'],
            'requester_unit' => ['nullable','string','max:255'],
            'pic_name' => ['nullable','string','max:255'],
            'description' => ['nullable','string','max:5000'],
            'evidence_link' => ['nullable','url:http,https','max:2048'],
        ]);
        $data['title'] = trim($data['title']);
        if ($data['title'] === '') {
            throw ValidationException::withMessages(['title' => 'Judul wajib diisi.']);
        }
        return CalendarSpan::normalize($data);
    }
    public function store(Request $request)
    {
        $this->authorizeAction($request, 'schedule.content.manage');
        $data = $this->payload($request);
        $data['created_by'] = $data['updated_by'] = $request->user()->id;
        $row = CalendarContent::create($data);
        return response()->json(['data' => $row], 201);
    }
    public function update(Request $request, int $id)
    {
        $this->authorizeAction($request, 'schedule.content.manage');
        $data = $this->payload($request);
        $expected = $request->validate(['updated_at' => ['required','string']])['updated_at'];
        $row = DB::transaction(function () use ($id, $data, $expected, $request) {
            $row = CalendarContent::lockForUpdate()->findOrFail($id);
            abort_if($row->updated_at?->toJSON() !== $expected, 409,
                'Konten sudah diperbarui pengguna lain. Buka ulang sebelum mengedit.');
            $data['updated_by'] = $request->user()->id;
            $row->fill($data);
            // Maintain an advancing version even for edits in the same second.
            $row->updated_at = now()->max($row->updated_at->copy()->addSecond());
            $row->save();
            return $row;
        });
        return response()->json(['data' => $row]);
    }
    private function event(CalendarContent $row): array
    {
        return array_merge(CalendarSpan::values($row->getAttributes()), [
            'id' => 'content-' . $row->id,
            'title' => $row->title,
            'backgroundColor' => '#0F766E', 'borderColor' => '#0F766E',
            'extendedProps' => array_merge($row->toArray(), [
                'source_type' => 'content', 'source_id' => $row->id,
                'status' => 'approved',
            ]),
        ]);
    }
}
