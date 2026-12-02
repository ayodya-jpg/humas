<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class OrganizationalUnit extends Model
{
    protected $table = 'organizational_units';

    /*
    |--------------------------------------------------------------------------
    | MASS ASSIGNMENT
    |--------------------------------------------------------------------------
    */

    protected $fillable = [
        'name',
        'is_active',
    ];

    /*
    |--------------------------------------------------------------------------
    | DATA CASTING
    |--------------------------------------------------------------------------
    */

    protected $casts = [
        'id' => 'integer',
        'is_active' => 'boolean',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    /*
    |--------------------------------------------------------------------------
    | SCOPE UNIT AKTIF
    |--------------------------------------------------------------------------
    |
    | Digunakan untuk dropdown pada:
    | - Tambah User
    | - Edit Profil
    | - Pengajuan Merchandise
    | - Layanan HUMAS
    | - Peminjaman SEKPiM
    | - Jadwal Direktorat
    |
    */

    public function scopeActive(
        Builder $query
    ): Builder {
        return $query->where(
            'is_active',
            true
        );
    }

    /*
    |--------------------------------------------------------------------------
    | SCOPE UNIT NONAKTIF
    |--------------------------------------------------------------------------
    */

    public function scopeInactive(
        Builder $query
    ): Builder {
        return $query->where(
            'is_active',
            false
        );
    }

    /*
    |--------------------------------------------------------------------------
    | SCOPE URUTKAN NAMA UNIT
    |--------------------------------------------------------------------------
    */

    public function scopeAlphabetical(
        Builder $query
    ): Builder {
        return $query->orderBy(
            'name',
            'asc'
        );
    }
}
