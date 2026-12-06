import { Controller, Get, Header, Param, ParseEnumPipe } from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { DAILY_RECORDS, type DailyRecord } from './records-overview.js';
import { RecordsService } from './records.service.js';

const DAILY_RECORD_ENUM = Object.fromEntries(DAILY_RECORDS.map((kind) => [kind, kind]));

@Controller('records')
export class RecordsController {
  constructor(private readonly records: RecordsService) {}

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  overview(@CurrentUser() user: SessionUser) {
    return this.records.overview(user.id);
  }

  @Get('daily/:kind')
  @Header('Cache-Control', 'no-store')
  daily(
    @CurrentUser() user: SessionUser,
    @Param('kind', new ParseEnumPipe(DAILY_RECORD_ENUM)) kind: DailyRecord,
  ) {
    return this.records.daily(user.id, kind);
  }
}
