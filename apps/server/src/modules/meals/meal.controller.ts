import { Body, Controller, Delete, Get, HttpCode, Put, Query } from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { CalorieEstimateService } from './calorie-estimate.service.js';
import {
  CalorieEstimateDto,
  MealDateDto,
  SaveMealDayDto,
  SchoolDto,
  SchoolSearchDto,
} from './meal.dto.js';
import { MealService } from './meal.service.js';
import { NeisService } from './neis.service.js';

@Controller('meals')
export class MealController {
  constructor(
    private readonly meals: MealService,
    private readonly neis: NeisService,
    private readonly calories: CalorieEstimateService,
  ) {}

  @Get()
  day(@CurrentUser() user: SessionUser, @Query() { date }: MealDateDto) {
    return this.meals.day(user.id, date);
  }

  @Get('history')
  history(@CurrentUser() user: SessionUser) {
    return this.meals.history(user.id);
  }

  @Get('today-progress')
  progress(@CurrentUser() user: SessionUser) {
    return this.meals.todayProgress(user.id);
  }

  @Get('calorie-estimate')
  estimate(@CurrentUser() user: SessionUser, @Query() { name }: CalorieEstimateDto) {
    return this.calories.estimate(user.id, name);
  }

  @Get('schools')
  schools(@Query() { q }: SchoolSearchDto) {
    return this.neis.schools(q);
  }

  @Get('school')
  async school(@CurrentUser() user: SessionUser) {
    return { school: await this.meals.school(user.id) };
  }

  @Put('school')
  setSchool(@CurrentUser() user: SessionUser, @Body() input: SchoolDto) {
    return this.meals.setSchool(user.id, input);
  }

  @Delete('school')
  @HttpCode(204)
  removeSchool(@CurrentUser() user: SessionUser) {
    return this.meals.removeSchool(user.id);
  }

  @Get('school/menus')
  menus(@CurrentUser() user: SessionUser, @Query() { date }: MealDateDto) {
    return this.meals.menus(user.id, date);
  }

  @Put('day')
  @HttpCode(204)
  saveDay(@CurrentUser() user: SessionUser, @Body() input: SaveMealDayDto) {
    return this.meals.saveDay(user.id, input);
  }
}
