import { Transform } from 'class-transformer';
import {
  Equals,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { RECORD_DATE_PATTERN } from '../../common/korean-day.js';

export const STRETCH_DIRECTION_MS = 10_000;
export const MEDITATION_SECONDS = 180;
export const CONDITION_NOTE_MAX = 60;

export class StartActivityDto {
  @IsIn(['meditation', 'shoulder-cross-body'])
  kind!: 'meditation' | 'shoulder-cross-body';
}

export class CompleteStretchDto {
  @Equals(STRETCH_DIRECTION_MS)
  leftMs!: number;

  @Equals(STRETCH_DIRECTION_MS)
  rightMs!: number;
}

export class CompleteMeditationDto {
  @IsInt()
  @Min(MEDITATION_SECONDS)
  playedSeconds!: number;
}

export class SaveConditionDto {
  @IsString()
  @Matches(RECORD_DATE_PATTERN)
  recordDate!: string;

  @IsInt()
  @Min(0)
  @Max(100)
  score!: number;

  /** A short word for the day. Omitted keeps the saved note; an empty string clears it. */
  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(CONDITION_NOTE_MAX)
  note?: string;
}
