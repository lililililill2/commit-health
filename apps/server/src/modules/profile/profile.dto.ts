import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import { AVATAR_OPTIONS } from './avatar-options.js';

/** 2–10 characters of Korean syllables, English letters or digits. */
export const NICKNAME_PATTERN = /^[가-힣A-Za-z0-9]{2,10}$/;

const isMultipleOf = (step: number) => (value: number) => value % step === 0;

export class AvatarDto {
  @IsIn(AVATAR_OPTIONS.hair) hair!: string;
  @IsIn(AVATAR_OPTIONS.hcol) hcol!: string;
  @IsIn(AVATAR_OPTIONS.eye) eye!: string;
  @IsIn(AVATAR_OPTIONS.mouth) mouth!: string;
  @IsIn(AVATAR_OPTIONS.nose) nose!: string;
  @IsIn(AVATAR_OPTIONS.beard) beard!: string;
  @IsIn(AVATAR_OPTIONS.skin) skin!: string;
  @IsIn(AVATAR_OPTIONS.body) body!: string;
  @IsIn(AVATAR_OPTIONS.top) top!: string;
  @IsIn(AVATAR_OPTIONS.bot) bot!: string;
  @IsIn(AVATAR_OPTIONS.prop) prop!: string;
  /** Missing from a web app older than head props. */
  @IsIn(AVATAR_OPTIONS.head) head: string = 'none';
}

export class SaveProfileDto {
  @IsString()
  @Matches(NICKNAME_PATTERN)
  nickname!: string;

  @IsIn(['TEEN', 'ADULT'])
  ageGroup!: 'TEEN' | 'ADULT';

  @IsIn([2, 4, 6])
  dailyRecordTarget!: number;

  @IsInt()
  @Min(240)
  @Max(720)
  sleepGoalMinutes!: number;

  @IsInt()
  @Min(0)
  @Max(1000)
  caffeineLimitMg!: number;

  @IsInt()
  @Min(0)
  @Max(7)
  stretchingPerWeek!: number;

  @IsInt()
  @Min(0)
  @Max(7)
  meditationPerWeek!: number;

  @IsInt()
  @Min(1_000)
  @Max(30_000)
  stepsGoal!: number;

  @IsDefined()
  @ValidateNested()
  @Type(() => AvatarDto)
  avatar!: AvatarDto;
}

/** Goal steps the onboarding and settings controls use; checked in the service. */
export const GOAL_STEPS = {
  sleepGoalMinutes: isMultipleOf(30),
  stepsGoal: isMultipleOf(500),
} as const;
