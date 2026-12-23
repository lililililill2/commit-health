import { IsIn } from 'class-validator';

import { PERIODS, type Period } from './retrospective-facts.js';

export class RetrospectivePeriodDto {
  @IsIn(PERIODS)
  period!: Period;
}
