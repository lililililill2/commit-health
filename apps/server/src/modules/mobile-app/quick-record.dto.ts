import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { RECORD_DATE_PATTERN } from '../../common/korean-day.js';
import { SaveConditionDto } from '../activity/activity.dto.js';
import { mealKinds, type MealKind } from '../meals/meal.dto.js';
import { CreateSleepDto } from '../sleep/create-sleep.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class QuickRecordDraftDto {
  @Transform(trim)
  @IsString()
  @Length(1, 500)
  text!: string;
}

export class QuickMealDto {
  @IsIn(mealKinds)
  kind!: MealKind;

  @Transform(trim)
  @IsString()
  @Length(1, 60)
  name!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.25)
  @Max(20)
  portions!: number;

  /** Energy of one serving. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(5000)
  kcal?: number | null;
}

export class QuickDrinkDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  catalogId?: string | null;

  @Transform(trim)
  @IsString()
  @Length(1, 60)
  name!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  caffeineMg!: number;

  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  time!: string;
}

export class SaveQuickRecordDto {
  @Matches(RECORD_DATE_PATTERN)
  recordDate!: string;

  @IsUUID('4')
  requestId!: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => CreateSleepDto)
  sleep?: CreateSleepDto;

  @IsArray()
  @ArrayMaxSize(20)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => QuickMealDto)
  meals!: QuickMealDto[];

  @IsArray()
  @ArrayMaxSize(10)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => QuickDrinkDto)
  drinks!: QuickDrinkDto[];

  @IsBoolean()
  caffeineFree!: boolean;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SaveConditionDto)
  condition?: SaveConditionDto;
}
