import {
  createParamDecorator,
  SetMetadata,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

export const PUBLIC_ROUTE = 'auth:public';
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
// Routes authenticated by a linked phone's bearer token instead of the browser session cookie.
export const APP_DEVICE_ROUTE = 'auth:app-device';

export interface SessionUser {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthenticatedSession {
  tokenHash: string;
  csrfToken: string;
  user: SessionUser;
}

export interface AppDeviceIdentity {
  id: string;
  userId: string;
  connectedOn: string;
}

export type AuthenticatedRequest = Request & {
  auth?: AuthenticatedSession;
  appDevice?: AppDeviceIdentity;
};

// Use this identity for every future user's data query; never trust a userId from the client.
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionUser => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().auth?.user;
    if (!user) throw new UnauthorizedException();
    return user;
  },
);

export const CurrentDevice = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AppDeviceIdentity => {
    const device = context.switchToHttp().getRequest<AuthenticatedRequest>().appDevice;
    if (!device) throw new UnauthorizedException();
    return device;
  },
);
