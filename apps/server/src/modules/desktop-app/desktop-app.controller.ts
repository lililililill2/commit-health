import { Body, Controller, Delete, Get, Header, HttpCode, Post, Put } from '@nestjs/common';

import {
  CurrentDesktop,
  CurrentUser,
  Public,
  type DesktopDeviceIdentity,
  type SessionUser,
} from '../../auth/auth-context.js';
import { DesktopConditionDto, DesktopPairDto, PairingCodeRequestDto } from './desktop-app.dto.js';
import { DesktopAppService } from './desktop-app.service.js';
import { DesktopAuth } from './desktop-device.guard.js';

/** Called by the desktop condition widget. */
@Controller('desktop')
export class DesktopAppClientController {
  constructor(private readonly desktop: DesktopAppService) {}

  @Public()
  @Post('auth/pair')
  @Header('Cache-Control', 'no-store')
  pair(@Body() input: DesktopPairDto) {
    return this.desktop.pair(input);
  }

  @DesktopAuth()
  @Delete('auth/session')
  @HttpCode(204)
  signOut(@CurrentDesktop() device: DesktopDeviceIdentity) {
    return this.desktop.signOut(device);
  }

  @DesktopAuth()
  @Get('condition')
  @Header('Cache-Control', 'no-store')
  condition(@CurrentDesktop() device: DesktopDeviceIdentity) {
    return this.desktop.condition(device);
  }

  @DesktopAuth()
  @Put('condition')
  saveCondition(
    @CurrentDesktop() device: DesktopDeviceIdentity,
    @Body() input: DesktopConditionDto,
  ) {
    return this.desktop.saveCondition(device, input);
  }
}

/** Called by the website with the browser session. */
@Controller('desktop')
export class DesktopAppWebController {
  constructor(private readonly desktop: DesktopAppService) {}

  @Post('pairing-code')
  @Header('Cache-Control', 'no-store')
  pairingCode(@CurrentUser() user: SessionUser, @Body() input: PairingCodeRequestDto) {
    return this.desktop.createPairingCode(user.id, input.challenge);
  }

  @Get('device')
  device(@CurrentUser() user: SessionUser) {
    return this.desktop.device(user.id);
  }

  @Delete('device')
  @HttpCode(204)
  disconnect(@CurrentUser() user: SessionUser) {
    return this.desktop.disconnect(user.id);
  }
}
