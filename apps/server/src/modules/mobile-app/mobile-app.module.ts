import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { RecordsModule } from '../records/records.module.js';
import { AppDeviceGuard } from './app-device.guard.js';
import { MobileAppClientController, MobileAppWebController } from './mobile-app.controller.js';
import { MobileAppService } from './mobile-app.service.js';

@Module({
  imports: [PrismaModule, AuthModule, RecordsModule],
  controllers: [MobileAppClientController, MobileAppWebController],
  providers: [MobileAppService, AppDeviceGuard],
})
export class MobileAppModule {}
