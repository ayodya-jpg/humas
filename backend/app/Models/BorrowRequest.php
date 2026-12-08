<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

class BorrowRequest extends Model
{
    public const TYPE_BORROW = 'borrow';

    public const TYPE_ASSET_REQUEST = 'asset_request';

    public const TYPES = [
        self::TYPE_BORROW,
        self::TYPE_ASSET_REQUEST,
    ];

    protected $fillable = [
        'work_started_at',
        'user_id',

        'unit_id',
        'unit_name',

        'borrow_code',
        'request_type',

        'pic_name',
        'pic_phone',

        'purpose',
        'activity_date',

        'borrow_date',
        'return_date',

        'status',
        'admin_note',

        'handover_evidence_path',
        'handover_evidence_name',
        'handover_evidence_mime',

        'return_evidence_path',
        'return_evidence_name',
        'return_evidence_mime',

        'submitted_at',
        'approved_at',
        'rejected_at',
        'borrowed_at',
        'returned_at',
        'completed_at',
    ];

    protected $casts = [
        'work_started_at' => 'datetime',
        'id' => 'integer',

        'user_id' => 'integer',

        'unit_id' => 'integer',

        'activity_date' => 'date:Y-m-d',

        'borrow_date' => 'date:Y-m-d',

        'return_date' => 'date:Y-m-d',

        'submitted_at' => 'datetime',

        'approved_at' => 'datetime',

        'rejected_at' => 'datetime',

        'borrowed_at' => 'datetime',

        'returned_at' => 'datetime',

        'completed_at' => 'datetime',
    ];

    protected $appends = [
        'handover_evidence_url',
        'return_evidence_url',
        'request_type_label',
    ];

    /*
    |--------------------------------------------------------------------------
    | RELASI PENGGUNA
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
    | RELASI MASTER UNIT
    |--------------------------------------------------------------------------
    */

    public function unit(): BelongsTo
    {
        return $this->belongsTo(
            OrganizationalUnit::class,
            'unit_id'
        );
    }

    /*
    |--------------------------------------------------------------------------
    | RELASI BARANG
    |--------------------------------------------------------------------------
    */

    public function items(): HasMany
    {
        return $this->hasMany(
            BorrowRequestItem::class
        );
    }

    public function getHandoverEvidenceUrlAttribute(): ?string
    {
        if (!$this->handover_evidence_path) {
            return null;
        }

        return asset(
            Storage::url(
                $this->handover_evidence_path
            )
        );
    }

    public function getReturnEvidenceUrlAttribute(): ?string
    {
        if (!$this->return_evidence_path) {
            return null;
        }

        return asset(
            Storage::url(
                $this->return_evidence_path
            )
        );
    }

    public function getRequestTypeLabelAttribute(): string
    {
        return match ($this->request_type) {

            self::TYPE_ASSET_REQUEST =>
                'Request Kop, Amplop & Map',

            self::TYPE_BORROW =>
                'Peminjaman Barang',

            default =>
                'Peminjaman Barang',
        };
    }

    public function isBorrowRequest(): bool
    {
        return $this->request_type ===
            self::TYPE_BORROW;
    }

    public function isAssetRequest(): bool
    {
        return $this->request_type ===
            self::TYPE_ASSET_REQUEST;
    }
}
