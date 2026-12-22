import { Controller, Get, Header, Param } from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { RetrospectivePeriodDto } from './retrospective.dto.js';
import { RetrospectiveService } from './retrospective.service.js';

@Controller('retrospectives')
export class RetrospectiveController {
  constructor(private readonly retrospective: RetrospectiveService) {}

  /** The room character's lines looking back over yesterday, the last 7 days or 30 days. */
  @Get(':period')
  @Header('Cache-Control', 'no-store')
  get(@CurrentUser() user: SessionUser, @Param() { period }: RetrospectivePeriodDto) {
    return this.retrospective.get(user.id, period);
  }
}
