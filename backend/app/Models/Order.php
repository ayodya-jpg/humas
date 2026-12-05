<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class Order extends Model
{
    protected $hidden = [
        'handover_evidence_path',
    ];
    protected $fillable = [
        'work_started_at',
        'user_id',
        'order_code',

        'event_name',

        'pic_name',
        'pic_phone',
        'unit_id',
        'unit_name',

        'institution_name',
        'guest_name',
        'guest_position',

        'activity_date',
        'pickup_date',

        'proof_link',
        'proof_file_path',
        'proof_file_name',
        'proof_file_mime',
        'handover_evidence_path',
        'handover_evidence_name',
        'handover_evidence_mime',
        'handover_evidence_uploaded_by',

        'status',

        'user_note',
        'admin_note',

        'submitted_at',
        'revision_requested_at',
        'resubmitted_at',
        'approved_at',
        'rejected_at',
        'completed_at',
    ];

    protected $appends = [
        'proof_file_url',
    ];

    protected $casts = [
        'work_started_at' => 'datetime',
        'unit_id' => 'integer',
        'id' => 'integer',
        'user_id' => 'integer',

        'activity_date' => 'date:Y-m-d',
        'pickup_date' => 'date:Y-m-d',

        'submitted_at' => 'datetime',
        'revision_requested_at' => 'datetime',
        'resubmitted_at' => 'datetime',
        'approved_at' => 'datetime',
        'rejected_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    /*
    |--------------------------------------------------------------------------
    | URL FILE ASLI
    |--------------------------------------------------------------------------
    |
    | Tidak ada konversi WebP maupun PDF.
    | File diunduh dalam format aslinya.
    |
    */

    public function getProofFileUrlAttribute(): ?string
    {
        if (!$this->proof_file_path) {
            return null;
        }

        return asset(
            Storage::url(
                $this->proof_file_path
            )
        );
    }

    /*
    |--------------------------------------------------------------------------
    | RELASI USER
    |--------------------------------------------------------------------------
    */

    public function user(): BelongsTo
    {
        return $this->belongsTo(
            User::class
        );
    }

    /*
    |--------------------------------------------------------------------------
    | RELASI ITEM MERCHANDISE
    |--------------------------------------------------------------------------
    */

    public function items(): HasMany
    {
        return $this->hasMany(
            OrderItem::class
        );
    }

    /*
    |--------------------------------------------------------------------------
    | RIWAYAT REVISI
    |--------------------------------------------------------------------------
    */

    public function revisionHistories(): HasMany
    {
        return $this
            ->hasMany(
                OrderRevisionHistory::class
            )
            ->orderByDesc(
                'requested_at'
            )
            ->orderByDesc(
                'id'
            );
    }

    /*
    |--------------------------------------------------------------------------
    | RIWAYAT REVISI TERBARU
    |--------------------------------------------------------------------------
    */

    public function latestRevisionHistory(): HasMany
    {
        return $this
            ->hasMany(
                OrderRevisionHistory::class
            )
            ->latest(
                'requested_at'
            )
            ->latest(
                'id'
            );
    }
}
