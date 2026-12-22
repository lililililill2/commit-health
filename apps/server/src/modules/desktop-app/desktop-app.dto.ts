import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { CONDITION_NOTE_MAX } from '../activity/activity.dto.js';

const BASE64URL_43 = /^[A-Za-z0-9_-]{43}$/;

export class PairingCodeRequestDto {
  /** base64url(SHA-256(verifier)) from the widget when the code is handed over by the browser. */
  @IsOptional()
  @IsString()
  @Matches(BASE64URL_43)
  challenge?: string;
}

export class DesktopPairDto {
  /** Shown as XXXX-XXXX; spaces, hyphens and case are ignored. */
  @IsString()
  @MaxLength(32)
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  deviceName!: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43,128}$/)
  verifier?: string;
}

export class DesktopConditionDto {
  @IsInt()
  @Min(0)
  @Max(100)
  score!: number;

  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(CONDITION_NOTE_MAX)
  note?: string;
}
