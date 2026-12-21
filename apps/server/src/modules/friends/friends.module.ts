import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { RecordsModule } from '../records/records.module.js';
import { FriendsController } from './friends.controller.js';
import { FriendsService } from './friends.service.js';

@Module({
  imports: [PrismaModule, RecordsModule],
  controllers: [FriendsController],
  providers: [FriendsService],
})
export class FriendsModule {}
