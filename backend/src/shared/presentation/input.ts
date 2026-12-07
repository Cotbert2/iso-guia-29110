import { BadRequestException } from '@nestjs/common';

export const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function uuid(value: unknown): string {
  if (typeof value !== 'string' || !uuidPattern.test(value))
    throw new BadRequestException('Identificador inválido');
  return value;
}

export function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('Datos inválidos');
  return value as Record<string, unknown>;
}

export function string(value: unknown, max = 255): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new BadRequestException('Texto inválido');
  return value.trim();
}

export function choice<T extends string>(
  value: unknown,
  choices: readonly T[],
): T {
  const selected = choices.find((option) => option === value);
  if (!selected) throw new BadRequestException('Opción inválida');
  return selected;
}
