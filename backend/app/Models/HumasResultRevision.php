<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HumasResultRevision extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'revision_number' => 'integer',
        'requested_at' => 'datetime',
        'resolved_at' => 'datetime',
    ];

    public function serviceRequest(): BelongsTo
    {
        return $this->belongsTo(
            HumasServiceRequest::class,
            'humas_service_request_id'
        );
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}