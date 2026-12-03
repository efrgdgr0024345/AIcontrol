<?php
declare(strict_types=1);
namespace AIcontrol;

use RuntimeException;

final class EverydayPathway
{
    public const DEFAULT = 'focused';
    public const CHOICES = [
        'scratch' => ['Scratch', 'A quick fix, spike or personal note. For example, correct a label or try a small idea.'],
        'focused' => ['Focused', 'A scoped feature or bug fix. For example, add a filter and check that it works.'],
        'structured' => ['Structured', 'Higher-risk or cross-cutting work. For example, coordinate a data migration with a reviewed rollback plan.'],
    ];

    public static function validate(string $pathway): string
    {
        if (!isset(self::CHOICES[$pathway])) {
            throw new RuntimeException('Choose Scratch, Focused or Structured before saving the intent.');
        }
        return $pathway;
    }

    public static function active(array $profile): ?string
    {
        return $profile['mode'] === 'everyday' ? ($profile['pathway'] ?? 'structured') : null;
    }

    public static function level(?string $pathway): int
    {
        return match ($pathway) {
            'scratch' => 0,
            'focused' => 1,
            'structured' => 2,
            null => 3,
        };
    }

    public static function label(?string $pathway): string
    {
        return $pathway === null ? 'NASA Managed' : self::CHOICES[$pathway][0];
    }

    public static function cycleRange(string $pathway): array
    {
        return $pathway === 'focused' ? [1, 3] : [3, 6];
    }

    public static function validateOperation(string $pathway, string $operation): void
    {
        if ($pathway === 'scratch' && in_array($operation, ['pathway', 'cycle'], true)) {
            throw new RuntimeException('Scratch offers advice on the intent and observations. Choose a planning pathway before requesting cycles.');
        }
    }

    public static function isForecast(array $cycle): bool
    {
        $payload = $cycle['payload'] ?? [];
        return $payload['forecast'] ?? empty($payload['commitment_refs']);
    }
}
