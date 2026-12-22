import { Controller, Get, Header, HttpCode, Param, Post } from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { RetrospectivePeriodDto } from './retrospective.dto.js';
import { RetrospectiveService } from './retrospective.service.js';

@Controller('retrospectives')
export class RetrospectiveController {
  constructor(private readonly retrospective: RetrospectiveService) {}

  /** Which periods are open yet and how many recorded days each has; registered before `:period`. */
  @Get()
  @Header('Cache-Control', 'no-store')
  status(@CurrentUser() user: SessionUser) {
    return this.retrospective.status(user.id);
  }

  /** The room character's lines looking back over yesterday, the last 7 days or 30 days. */
  @Get(':period')
  @Header('Cache-Control', 'no-store')
  get(@CurrentUser() user: SessionUser, @Param() { period }: RetrospectivePeriodDto) {
    return this.retrospective.get(user.id, period);
  }

  /** Coins for hearing a look back to the end; once a day, whichever period. */
  @Post(':period/reward')
  @HttpCode(200)
  reward(@CurrentUser() user: SessionUser, @Param() { period }: RetrospectivePeriodDto) {
    return this.retrospective.reward(user.id, period);
  }
}
