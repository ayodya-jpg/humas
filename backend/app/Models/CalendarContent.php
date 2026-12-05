<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CalendarContent extends Model
{
    protected $guarded = ['id'];
    protected $casts = [
        'event_date' => 'date:Y-m-d',
        'event_end_date' => 'date:Y-m-d',
        'all_day' => 'boolean',
    ];
}
