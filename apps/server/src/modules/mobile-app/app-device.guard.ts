import {
  applyDecorators,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { APP_DEVICE_ROUTE, type AuthenticatedRequest } from '../../auth/auth-context.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { hashToken } from '../auth/auth.service.js';

const BEARER = /^Bearer ([A-Za-z0-9_-]{43})$/;

@Injectable()
export class AppDeviceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = BEARER.exec(request.get('Authorization') ?? '')?.[1];
    const device = token
      ? await this.prisma.client.appDevice.findUnique({
          where: { tokenHash: hashToken(token) },
          select: { id: true, userId: true, connectedOn: true },
        })
      : null;
    if (!device) throw new UnauthorizedException('앱 연결이 필요해요.');
    request.appDevice = { ...device, connectedOn: device.connectedOn.toISOString().slice(0, 10) };
    return true;
  }
}

// Bearer tokens are not ambient browser credentials, so these routes skip cookie Origin/CSRF checks.
export const AppDeviceAuth = () =>
  applyDecorators(SetMetadata(APP_DEVICE_ROUTE, true), UseGuards(AppDeviceGuard));
