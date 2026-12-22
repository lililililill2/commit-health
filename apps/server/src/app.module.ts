import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { validateEnvironment } from './config/environment.js';
import { HealthModule } from './modules/health/health.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { SleepModule } from './modules/sleep/sleep.module.js';
import { ActivityModule } from './modules/activity/activity.module.js';
import { CaffeineModule } from './modules/caffeine/caffeine.module.js';
import { MealModule } from './modules/meals/meal.module.js';
import { DevRecordsModule } from './modules/dev-records/dev-records.module.js';
import { MobileAppModule } from './modules/mobile-app/mobile-app.module.js';
import { DesktopAppModule } from './modules/desktop-app/desktop-app.module.js';
import { ProfileModule } from './modules/profile/profile.module.js';
import { RecordsModule } from './modules/records/records.module.js';
import { FriendsModule } from './modules/friends/friends.module.js';
import { ShopModule } from './modules/shop/shop.module.js';
import { RetrospectiveModule } from './modules/retrospective/retrospective.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnvironment }),
    HealthModule,
    AuthModule,
    SleepModule,
    ActivityModule,
    CaffeineModule,
    MealModule,
    DevRecordsModule,
    MobileAppModule,
    DesktopAppModule,
    ProfileModule,
    RecordsModule,
    FriendsModule,
    ShopModule,
    RetrospectiveModule,
  ],
})
export class AppModule {}
