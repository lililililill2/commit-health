import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { RECORD_DATE_PATTERN } from '../../common/korean-day.js';

/** Today plus the previous 7 Korean days. */
export const MAX_SYNC_DAYS = 8;

export class AppSignInDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4_096)
  idToken!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  nonce!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  deviceName!: string;
}

export class DailyMetricDto {
  @IsString()
  @Matches(RECORD_DATE_PATTERN)
  recordDate!: string;

  // null means Health Connect had no data for the day, which differs from 0.
  @ValidateIf((_: DailyMetricDto, value: unknown) => value !== null)
  @IsInt()
  @Min(0)
  @Max(100_000)
  steps!: number | null;

  @ValidateIf((_: DailyMetricDto, value: unknown) => value !== null)
  @IsInt()
  @Min(0)
  @Max(150_000)
  distanceMeters!: number | null;
}

export class SyncMetricsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_SYNC_DAYS)
  @ValidateNested({ each: true })
  @Type(() => DailyMetricDto)
  days!: DailyMetricDto[];
}
