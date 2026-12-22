import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { RecordsModule } from '../records/records.module.js';
import { ShopController } from './shop.controller.js';
import { ShopService } from './shop.service.js';

@Module({
  imports: [PrismaModule, RecordsModule],
  controllers: [ShopController],
  providers: [ShopService],
})
export class ShopModule {}
