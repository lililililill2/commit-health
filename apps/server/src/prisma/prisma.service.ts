import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../generated/prisma/client.js';

@Injectable()
export class PrismaService implements OnModuleDestroy {
  private instance?: PrismaClient;

  constructor(private readonly config: ConfigService) {}

  get client(): PrismaClient {
    if (!this.instance) {
      const connectionString = this.config.getOrThrow<string>('DATABASE_URL');
      this.instance = new PrismaClient({
        // Keep idle connections for a minute so each request does not pay a new TLS handshake.
        adapter: new PrismaPg({
          connectionString,
          connectionTimeoutMillis: 5_000,
          idleTimeoutMillis: 60_000,
        }),
        // Prisma's 2s default to start a transaction is too short when a serverless instance
        // cold-starts while Neon wakes from autosuspend (P2028 in production).
        transactionOptions: { maxWait: 10_000, timeout: 15_000 },
      });
    }
    return this.instance;
  }

  async onModuleDestroy(): Promise<void> {
    await this.instance?.$disconnect();
  }
}
