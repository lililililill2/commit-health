import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { CalorieEstimateService } from './calorie-estimate.service.js';
import { MealController } from './meal.controller.js';
import { MealService } from './meal.service.js';
import { NeisService } from './neis.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [MealController],
  providers: [MealService, NeisService, CalorieEstimateService],
  exports: [MealService],
})
export class MealModule {}
