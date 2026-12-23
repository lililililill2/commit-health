import { Module } from '@nestjs/common';

import { PrismaModule } from '../../prisma/prisma.module.js';
import { RetrospectiveController } from './retrospective.controller.js';
import { RetrospectiveService } from './retrospective.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [RetrospectiveController],
  providers: [RetrospectiveService],
})
export class RetrospectiveModule {}
