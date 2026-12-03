<?php

namespace App\Services;

use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\IOFactory;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;
use ZipArchive;

class VerifiedDashboardExcelService extends DashboardExcelService
{
    /*
    |--------------------------------------------------------------------------
    | DOWNLOAD DASHBOARD EXCEL
    |--------------------------------------------------------------------------
    |
    | Mendukung BinaryFileResponse dan StreamedResponse.
    | File harus lolos validasi sebelum dikirim ke browser.
    |
    */

    public function download(
        Collection $requests,
        array $summary,
        array $filters,
        array $report = []
    ): Response {

        $temporaryFile = null;

        try {

            $original = parent::download(
                $requests,
                $summary,
                $filters,
                $report
            );

            /*
            |--------------------------------------------------------------------------
            | MEKANISME BARU: BINARY FILE RESPONSE
            |--------------------------------------------------------------------------
            */

            if ($original instanceof BinaryFileResponse) {

                $temporaryFile = $original
                    ->getFile()
                    ->getPathname();

                $this->verifyXlsx(
                    $temporaryFile
                );

                $original->headers->set(
                    'X-HUMAS-XLSX-Validated',
                    '1'
                );

                $original->headers->set(
                    'X-Content-Type-Options',
                    'nosniff'
                );

                $original->headers->set(
                    'Cache-Control',
                    'private, no-store, no-cache, must-revalidate'
                );

                $original->deleteFileAfterSend(true);

                return $original;
            }

            /*
            |--------------------------------------------------------------------------
            | KOMPATIBILITAS MEKANISME STREAM LAMA
            |--------------------------------------------------------------------------
            */

            if (!($original instanceof StreamedResponse)) {

                throw new RuntimeException(
                    'Generator dashboard tidak menghasilkan respons Excel yang didukung.'
                );

            }

            $directory = storage_path('app');

            if (
                !is_dir($directory) ||
                !is_writable($directory)
            ) {

                throw new RuntimeException(
                    'Folder storage/app Laravel tidak bisa ditulis.'
                );

            }

            $temporaryFile = tempnam(
                $directory,
                'humas_excel_'
            );

            if ($temporaryFile === false) {

                $temporaryFile = null;

                throw new RuntimeException(
                    'Tidak dapat membuat file sementara Excel.'
                );

            }

            /*
             * Simpan hasil stream ke file terlebih dahulu.
             */

            $this->saveOriginalStream(
                $original,
                $temporaryFile
            );

            /*
             * Pastikan workbook valid.
             */

            $this->verifyXlsx(
                $temporaryFile
            );

            /*
             * Bentuk nama file laporan.
             */

            $start = preg_replace(
                '/[^0-9-]/',
                '',
                (string) (
                    $filters['start_date'] ??
                    now()->toDateString()
                )
            );

            $end = preg_replace(
                '/[^0-9-]/',
                '',
                (string) (
                    $filters['end_date'] ??
                    now()->toDateString()
                )
            );

            $filename = sprintf(
                'Laporan_Dashboard_HUMAS_SEKPIM_%s_sd_%s.xlsx',
                $start,
                $end
            );

            clearstatcache(
                true,
                $temporaryFile
            );

            /*
             * File sudah selesai dibuat dan divalidasi.
             * Tidak menggunakan streaming langsung.
             */

            return response()
                ->download(
                    $temporaryFile,
                    $filename,
                    [
                        'Content-Type' =>
                            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

                        'Cache-Control' =>
                            'private, no-store, no-cache, must-revalidate',

                        'Pragma' =>
                            'no-cache',

                        'X-Content-Type-Options' =>
                            'nosniff',

                        'X-HUMAS-XLSX-Validated' =>
                            '1',
                    ]
                )
                ->deleteFileAfterSend(true);

        } catch (Throwable $error) {

            /*
             * Bersihkan file sementara apabila export gagal.
             */

            if (
                is_string($temporaryFile) &&
                is_file($temporaryFile)
            ) {

                @unlink($temporaryFile);

            }

            /*
             * Catat error asli pada log Laravel.
             */

            report($error);

            throw new RuntimeException(
                'Export Excel gagal. File tidak dapat dihasilkan atau divalidasi.',
                0,
                $error
            );

        }
    }

    /*
    |--------------------------------------------------------------------------
    | SIMPAN STREAM KE FILE SEMENTARA
    |--------------------------------------------------------------------------
    */

    private function saveOriginalStream(
        StreamedResponse $response,
        string $destination
    ): void {

        $file = @fopen(
            $destination,
            'wb'
        );

        if ($file === false) {

            throw new RuntimeException(
                'Tidak dapat membuka file Excel sementara untuk ditulis.'
            );

        }

        $initialBufferLevel = ob_get_level();

        $writeError = false;

        $generationError = null;

        $bufferStarted = ob_start(

            static function (
                string $buffer
            ) use (
                $file,
                &$writeError
            ): string {

                $length = strlen($buffer);

                $offset = 0;

                while ($offset < $length) {

                    $written = @fwrite(
                        $file,
                        substr(
                            $buffer,
                            $offset
                        )
                    );

                    if (
                        $written === false ||
                        $written === 0
                    ) {

                        $writeError = true;

                        break;

                    }

                    $offset += $written;

                }

                return '';

            },
            8192
        );

        if (!$bufferStarted) {

            fclose($file);

            throw new RuntimeException(
                'Gagal menyiapkan output buffer Excel.'
            );

        }

        try {

            $response->sendContent();

        } catch (Throwable $error) {

            $generationError = $error;

        } finally {

            while (
                ob_get_level() >
                $initialBufferLevel
            ) {

                ob_end_flush();

            }

            fflush($file);

            fclose($file);

        }

        if ($generationError !== null) {

            throw $generationError;

        }

        if ($writeError) {

            throw new RuntimeException(
                'Penulisan file Excel sementara tidak selesai.'
            );

        }
    }

    /*
    |--------------------------------------------------------------------------
    | VALIDASI FILE XLSX
    |--------------------------------------------------------------------------
    */

    private function verifyXlsx(
        string $path
    ): void {

        clearstatcache(
            true,
            $path
        );

        /*
        |--------------------------------------------------------------------------
        | 1. CEK KEBERADAAN DAN UKURAN FILE
        |--------------------------------------------------------------------------
        */

        if (
            !is_file($path) ||
            !is_readable($path) ||
            (filesize($path) ?: 0) < 200
        ) {

            throw new RuntimeException(
                'Hasil export kosong, terlalu kecil, atau tidak dapat dibaca.'
            );

        }

        /*
        |--------------------------------------------------------------------------
        | 2. CEK HEADER XLSX
        |--------------------------------------------------------------------------
        */

        $handle = @fopen(
            $path,
            'rb'
        );

        if ($handle === false) {

            throw new RuntimeException(
                'File export tidak dapat diperiksa.'
            );

        }

        try {

            $magic = fread(
                $handle,
                4
            );

        } finally {

            fclose($handle);

        }

        if ($magic !== "PK\x03\x04") {

            throw new RuntimeException(
                'Isi file bukan XLSX/ZIP yang valid.'
            );

        }

        /*
        |--------------------------------------------------------------------------
        | 3. CEK EKSTENSI ZIP
        |--------------------------------------------------------------------------
        */

        if (!class_exists(ZipArchive::class)) {

            throw new RuntimeException(
                'Ekstensi ZIP PHP belum tersedia.'
            );

        }

        /*
        |--------------------------------------------------------------------------
        | 4. CEK INTEGRITAS ZIP
        |--------------------------------------------------------------------------
        */

        $zip = new ZipArchive();

        $result = $zip->open(
            $path,
            ZipArchive::CHECKCONS
        );

        if ($result !== true) {

            throw new RuntimeException(
                'File ZIP Excel tidak lengkap atau rusak. Kode: ' .
                $result
            );

        }

        /*
        |--------------------------------------------------------------------------
        | 5. CEK STRUKTUR WORKBOOK
        |--------------------------------------------------------------------------
        */

        try {

            $requiredFiles = [
                '[Content_Types].xml',
                '_rels/.rels',
                'xl/workbook.xml',
                'xl/_rels/workbook.xml.rels',
                'xl/worksheets/sheet1.xml',
            ];

            foreach ($requiredFiles as $required) {

                if (
                    $zip->locateName(
                        $required
                    ) === false
                ) {

                    throw new RuntimeException(
                        'Komponen Excel tidak ditemukan: ' .
                        $required
                    );

                }

            }

        } finally {

            $zip->close();

        }

        /*
        |--------------------------------------------------------------------------
        | 6. UJI BACA ULANG WORKBOOK
        |--------------------------------------------------------------------------
        */

        $workbook = null;

        $reader = null;

        try {

            $reader = IOFactory::createReader(
                'Xlsx'
            );

            $reader->setReadDataOnly(true);

            $workbook = $reader->load(
                $path
            );

            if (
                $workbook->getSheetCount() < 1
            ) {

                throw new RuntimeException(
                    'Workbook Excel tidak memiliki worksheet.'
                );

            }

        } catch (Throwable $error) {

            throw new RuntimeException(
                'Workbook tidak dapat dibaca kembali: ' .
                $error->getMessage(),
                0,
                $error
            );

        } finally {

            if ($workbook !== null) {

                $workbook->disconnectWorksheets();

            }

            unset(
                $workbook,
                $reader
            );

        }
    }
}
