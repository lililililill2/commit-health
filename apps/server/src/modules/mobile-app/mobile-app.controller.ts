import { Body, Controller, Delete, Get, HttpCode, Post, Put } from '@nestjs/common';

import {
  CurrentDevice,
  CurrentUser,
  Public,
  type AppDeviceIdentity,
  type SessionUser,
} from '../../auth/auth-context.js';
import { AppDeviceAuth } from './app-device.guard.js';
import { AppSignInDto, SyncMetricsDto } from './mobile-app.dto.js';
import { MobileAppService } from './mobile-app.service.js';

/** Called by the Android app. */
@Controller('app')
export class MobileAppClientController {
  constructor(private readonly app: MobileAppService) {}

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
