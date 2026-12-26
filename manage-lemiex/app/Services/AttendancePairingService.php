<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Collection;

class AttendancePairingService
{
    public function summarize(iterable $logs): array
    {
        $scans = collect($logs)
            ->map(function ($log) {
                $value = is_object($log) ? $log->check_time : $log['check_time'];

                return Carbon::parse($value);
            })
            ->sortBy(fn (Carbon $scan) => $scan->getTimestamp())
            ->values();

        $sessions = new Collection();
        $totalSeconds = 0;

        for ($index = 0; $index + 1 < $scans->count(); $index += 2) {
            $checkIn = $scans[$index];
            $checkOut = $scans[$index + 1];
            $seconds = $checkOut->gt($checkIn)
                ? (int) $checkIn->diffInSeconds($checkOut)
                : 0;

            $totalSeconds += $seconds;
            $sessions->push([
                'check_in' => $checkIn->format('Y-m-d H:i:s'),
                'check_out' => $checkOut->format('Y-m-d H:i:s'),
                'worked_seconds' => $seconds,
            ]);
        }

        $hasMissingPair = $scans->count() % 2 === 1;
        $lastCompletedSession = $sessions->last();

        return [
            'check_in' => $scans->isNotEmpty() ? $scans->first()->format('Y-m-d H:i:s') : null,
            'check_out' => $lastCompletedSession['check_out'] ?? null,
            'scan_count' => $scans->count(),
            'total_seconds' => $totalSeconds,
            'is_missing_pair' => $hasMissingPair,
            'unmatched_check_time' => $hasMissingPair ? $scans->last()->format('Y-m-d H:i:s') : null,
            'sessions' => $sessions->all(),
        ];
    }
}
