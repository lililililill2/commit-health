import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { DesktopAppClientController, DesktopAppWebController } from './desktop-app.controller.js';
import { DesktopAppService } from './desktop-app.service.js';
import { DesktopDeviceGuard } from './desktop-device.guard.js';

@Module({
  imports: [PrismaModule, ActivityModule],
  controllers: [DesktopAppClientController, DesktopAppWebController],
  providers: [DesktopAppService, DesktopDeviceGuard],
})
export class DesktopAppModule {}
