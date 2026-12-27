import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseEnumPipe,
  Post,
  Put,
} from '@nestjs/common';

import {
  CurrentDevice,
  CurrentUser,
  Public,
  type AppDeviceIdentity,
  type SessionUser,
} from '../../auth/auth-context.js';
import { DAILY_RECORDS, type DailyRecord } from '../records/records-overview.js';
import { RecordsService } from '../records/records.service.js';
import { AppDeviceAuth } from './app-device.guard.js';
import { AppSignInDto, SyncMetricsDto } from './mobile-app.dto.js';
import { MobileAppService } from './mobile-app.service.js';
import { QuickRecordDraftDto, SaveQuickRecordDto } from './quick-record.dto.js';
import { QuickRecordService } from './quick-record.service.js';

const DAILY_RECORD_ENUM = Object.fromEntries(DAILY_RECORDS.map((kind) => [kind, kind]));

/** Called by the Android app. */
@Controller('app')
export class MobileAppClientController {
  constructor(
    private readonly app: MobileAppService,
    private readonly records: RecordsService,
    private readonly quick: QuickRecordService,
  ) {}

  @Public()
  @Post('auth/nonce')
  nonce() {
    return this.app.createNonce();
  }

  @Public()
  @Post('auth/google')
  signIn(@Body() input: AppSignInDto) {
    return this.app.signIn(input);
  }

  @AppDeviceAuth()
  @Delete('auth/session')
  @HttpCode(204)
  signOut(@CurrentDevice() device: AppDeviceIdentity) {
    return this.app.signOut(device);
  }

  @AppDeviceAuth()
  @Put('metrics')
  @HttpCode(204)
  sync(@CurrentDevice() device: AppDeviceIdentity, @Body() input: SyncMetricsDto) {
    return this.app.sync(device, input);
  }

  /** The phone's today screen: profile, heatmap and today's records, read-only. */
  @AppDeviceAuth()
  @Get('home')
  @Header('Cache-Control', 'no-store')
  home(@CurrentDevice() device: AppDeviceIdentity) {
    return this.app.home(device.userId);
  }

  @AppDeviceAuth()
  @Get('records/daily/:kind')
  @Header('Cache-Control', 'no-store')
  daily(
    @CurrentDevice() device: AppDeviceIdentity,
    @Param('kind', new ParseEnumPipe(DAILY_RECORD_ENUM)) kind: DailyRecord,
  ) {
    return this.records.daily(device.userId, kind);
  }

  /** Turns what the user said into records to check; saves nothing. */
  @AppDeviceAuth()
  @Post('quick-record/draft')
  @HttpCode(200)
  draft(@CurrentDevice() device: AppDeviceIdentity, @Body() input: QuickRecordDraftDto) {
    return this.quick.draft(device.userId, input.text);
  }

  /** Saves the records the user confirmed on the phone. */
  @AppDeviceAuth()
  @Post('quick-record')
  @HttpCode(200)
  saveQuick(@CurrentDevice() device: AppDeviceIdentity, @Body() input: SaveQuickRecordDto) {
    return this.quick.save(device.userId, input);
  }
}

/** Called by the website with the browser session. */
@Controller('app')
export class MobileAppWebController {
  constructor(private readonly app: MobileAppService) {}

  @Get('device')
  device(@CurrentUser() user: SessionUser) {
    return this.app.device(user.id);
  }

  @Delete('device')
  @HttpCode(204)
  disconnect(@CurrentUser() user: SessionUser) {
    return this.app.disconnect(user.id);
  }

  @Get('metrics/today')
  today(@CurrentUser() user: SessionUser) {
    return this.app.todayMetrics(user.id);
  }
}
