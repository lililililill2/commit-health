import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CaffeineModule } from '../caffeine/caffeine.module.js';
import { MealModule } from '../meals/meal.module.js';
import { RecordsModule } from '../records/records.module.js';
import { SleepModule } from '../sleep/sleep.module.js';
import { AppDeviceGuard } from './app-device.guard.js';
import { MobileAppClientController, MobileAppWebController } from './mobile-app.controller.js';
import { MobileAppService } from './mobile-app.service.js';
import { QuickRecordService } from './quick-record.service.js';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    RecordsModule,
    SleepModule,
    CaffeineModule,
    MealModule,
    ActivityModule,
  ],
  controllers: [MobileAppClientController, MobileAppWebController],
  providers: [MobileAppService, QuickRecordService, AppDeviceGuard],
})
export class MobileAppModule {}
