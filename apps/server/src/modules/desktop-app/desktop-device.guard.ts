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
export class DesktopDeviceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = BEARER.exec(request.get('Authorization') ?? '')?.[1];
    const device = token
      ? await this.prisma.client.desktopDevice.findUnique({
          where: { tokenHash: hashToken(token) },
          select: { id: true, userId: true },
        })
      : null;
    if (!device) throw new UnauthorizedException('위젯 연결이 필요해요.');
    request.desktopDevice = device;
    return true;
  }
}

// Like AppDeviceAuth: bearer tokens are not ambient browser credentials, so SessionGuard and its
// cookie Origin/CSRF checks are skipped and this guard authenticates the widget instead.
export const DesktopAuth = () =>
  applyDecorators(SetMetadata(APP_DEVICE_ROUTE, true), UseGuards(DesktopDeviceGuard));
