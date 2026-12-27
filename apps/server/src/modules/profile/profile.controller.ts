import { Body, Controller, Get, Header, Put } from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { SaveProfileDto, VillageVisibilityDto } from './profile.dto.js';
import { ProfileService } from './profile.service.js';

@Controller('profile')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get(@CurrentUser() user: SessionUser) {
    return this.profile.get(user.id);
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  save(@CurrentUser() user: SessionUser, @Body() input: SaveProfileDto) {
    return this.profile.save(user.id, input);
  }

  @Put('village')
  @Header('Cache-Control', 'no-store')
  setVillageVisibility(@CurrentUser() user: SessionUser, @Body() input: VillageVisibilityDto) {
    return this.profile.setVillageVisibility(user.id, input.visible);
  }
}
