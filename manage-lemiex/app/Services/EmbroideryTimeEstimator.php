<?php

namespace App\Services;

final class EmbroideryTimeEstimator
{
    private const DEFAULT_SPM = 750;
    private const SLOW_SPM = 550;

    /**
     * Estimate one item's machine time from its *_dst metadata.
     *
     * Color changes are counted once per unique code across the whole item.
     * When old rows have only color_count, use the largest side count rather
     * than summing sides, which avoids charging duplicate colors repeatedly.
     */
    public function estimate(?string $style, iterable $metas): array
    {
        $positions = [];
        $uniqueColors = [];
        $largestLegacyColorCount = 0;
        $hasLegacyColorFallback = false;
        $stitchMinutes = 0.0;
        $totalStitches = 0;

        foreach ($metas as $meta) {
            $key = (string) $this->value($meta, 'meta_key', '');
            if (!str_ends_with($key, '_dst')) {
                continue;
            }

            $position = substr($key, 0, -4);
            $manualStitches = $this->nullableInt($this->value($meta, 'manual_stitch_count'));
            $automaticStitches = $this->nullableInt($this->value($meta, 'switch'));
            $stitches = max(0, $manualStitches ?? $automaticStitches ?? 0);
            $spm = $this->spmFor($style, $position);
            $minutes = $stitches > 0 ? $stitches / $spm : 0.0;

            $codes = $this->parseColorCodes($this->value($meta, 'color_codes'));
            foreach ($codes as $code) {
                $uniqueColors[$code] = true;
            }

            $colorCount = max(0, $this->nullableInt($this->value($meta, 'color_count')) ?? 0);
            if ($colorCount > 0 && $codes === []) {
                $hasLegacyColorFallback = true;
                $largestLegacyColorCount = max($largestLegacyColorCount, $colorCount);
            }

            $totalStitches += $stitches;
            $stitchMinutes += $minutes;
            $positions[] = [
                'position' => $position,
                'stitch_count' => $stitches,
                'spm' => $spm,
                'minutes' => round($minutes, 1),
                'color_codes' => $codes,
            ];
        }

        $uniqueColorCount = max(count($uniqueColors), $largestLegacyColorCount);
        $colorChangeMinutes = (float) $uniqueColorCount;
        $available = $totalStitches > 0 || $uniqueColorCount > 0;

        return [
            'available' => $available,
            'minutes' => $available ? round($stitchMinutes + $colorChangeMinutes, 1) : null,
            'stitch_minutes' => round($stitchMinutes, 1),
            'color_change_minutes' => $colorChangeMinutes,
            'stitch_count' => $totalStitches,
            'unique_color_count' => $uniqueColorCount,
            'color_codes' => array_keys($uniqueColors),
            'color_source' => $hasLegacyColorFallback ? 'codes_with_count_fallback' : 'codes',
            'positions' => $positions,
        ];
    }

    private function spmFor(?string $style, string $position): int
    {
        $normalizedPosition = strtolower(str_replace('-', '_', $position));
        if ($normalizedPosition === 'neck' || str_contains($normalizedPosition, 'sleeve')) {
            return self::SLOW_SPM;
        }

        $normalizedStyle = strtolower(trim((string) $style));
        if (str_starts_with($normalizedStyle, 't-shirt') || str_starts_with($normalizedStyle, 'tshirt')) {
            return self::SLOW_SPM;
        }

        return self::DEFAULT_SPM;
    }

    private function parseColorCodes(mixed $value): array
    {
        if (!is_string($value) || trim($value) === '') {
            return [];
        }

        return array_values(array_unique(array_filter(
            preg_split('/[\s,_|;]+/', trim($value)) ?: [],
            static fn (string $code): bool => $code !== ''
        )));
    }

    private function nullableInt(mixed $value): ?int
    {
        return is_numeric($value) ? (int) $value : null;
    }

    private function value(mixed $source, string $key, mixed $default = null): mixed
    {
        if (is_array($source)) {
            return $source[$key] ?? $default;
        }

        if (is_object($source)) {
            return $source->{$key} ?? $default;
        }

        return $default;
    }
}
