import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as oidc from 'openid-client';

import { equalToken } from './auth.service.js';

const ID_TOKEN_CLAIMS = new Set(['iss', 'aud', 'azp', 'exp', 'iat', 'nonce', 'sub', 'auth_time']);

/** Allowlisted failure category for logs; never includes token contents or messages. */
function idTokenFailure(error: unknown): string {
  const code = (error as { code?: unknown })?.code;
  const claim = (error as { cause?: { claim?: unknown } })?.cause?.claim;
  const safeCode = typeof code === 'string' && /^[A-Z_]{1,64}$/.test(code) ? code : 'unknown';
  const safeClaim = typeof claim === 'string' && ID_TOKEN_CLAIMS.has(claim) ? claim : '-';
  return `code=${safeCode}, claim=${safeClaim}`;
}

export interface OAuthChecks {
  state: string;
  nonce: string;
  codeVerifier: string;
}

export function oauthCallbackState(query: string): string {
  if (query.length > 8_192) throw new UnauthorizedException('Invalid OAuth response');
  const states = new URLSearchParams(query).getAll('state');
  if (states.length !== 1 || !/^[A-Za-z0-9_-]{43}$/.test(states[0]))
    throw new UnauthorizedException('Invalid OAuth response');
  return states[0];
}

@Injectable()
export class GoogleOidcService {
  private configuration?: Promise<oidc.Configuration>;
  private idTokenConfiguration?: Promise<oidc.Configuration>;
  private readonly logger = new Logger(GoogleOidcService.name);
  constructor(private readonly config: ConfigService) {}

  protected getConfiguration(): Promise<oidc.Configuration> {
    if (!this.configuration) {
      const id = this.config.get<string>('GOOGLE_CLIENT_ID');
      const secret = this.config.get<string>('GOOGLE_CLIENT_SECRET');
      if (!id || !secret) throw new ServiceUnavailableException('Google login is not configured');
      this.configuration = oidc
        .discovery(
          new URL('https://accounts.google.com'),
          id,
          { client_secret: secret },
          oidc.ClientSecretPost(secret),
          {
            timeout: 10,
            execute: [oidc.enableNonRepudiationChecks],
          },
        )
        .catch(() => {
          this.configuration = undefined;
          throw new ServiceUnavailableException('Google login is unavailable');
        });
    }
    return this.configuration;
  }

  // Public-client configuration for verifying ID tokens obtained by the Android app.
  protected getIdTokenConfiguration(): Promise<oidc.Configuration> {
    if (!this.idTokenConfiguration) {
      const id = this.config.get<string>('GOOGLE_CLIENT_ID');
      if (!id) throw new ServiceUnavailableException('Google login is not configured');
      this.idTokenConfiguration = oidc
        .discovery(new URL('https://accounts.google.com'), id, undefined, oidc.None(), {
          timeout: 10,
          execute: [oidc.useIdTokenResponseType],
        })
        .catch(() => {
          this.idTokenConfiguration = undefined;
          throw new ServiceUnavailableException('Google login is unavailable');
        });
    }
    return this.idTokenConfiguration;
  }

  /** Verifies signature, issuer, audience (the web client ID), expiry and nonce; returns `sub`. */
  async verifyIdToken(idToken: string, nonce: string): Promise<string> {
    const configuration = await this.getIdTokenConfiguration();
    const response = new URL('https://app.invalid/');
    response.hash = new URLSearchParams({ id_token: idToken }).toString();
    let sub: unknown;
    try {
      sub = (await oidc.implicitAuthentication(configuration, response, nonce)).sub;
    } catch (error) {
      this.logger.warn(`App ID token rejected: ${idTokenFailure(error)}`);
      throw new UnauthorizedException('Invalid identity');
    }
    if (typeof sub !== 'string' || !sub || sub.length > 255)
      throw new UnauthorizedException('Invalid identity');
    return sub;
  }

  async begin(): Promise<OAuthChecks & { url: string }> {
    const configuration = await this.getConfiguration();
    const codeVerifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const url = oidc.buildAuthorizationUrl(configuration, {
      redirect_uri: this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
      scope: 'openid',
      response_type: 'code',
      state,
      nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: 'S256',
    });
    return { url: url.href, state, nonce, codeVerifier };
  }

  async complete(query: string, checks: OAuthChecks): Promise<string> {
    if (!equalToken(oauthCallbackState(query), checks.state))
      throw new UnauthorizedException('Invalid OAuth response');
    const url = new URL(this.config.getOrThrow<string>('GOOGLE_CALLBACK_URL'));
    url.search = query;
    const tokens = await oidc.authorizationCodeGrant(await this.getConfiguration(), url, {
      expectedState: checks.state,
      expectedNonce: checks.nonce,
      pkceCodeVerifier: checks.codeVerifier,
      idTokenExpected: true,
    });
    const sub = tokens.claims()?.sub;
    if (typeof sub !== 'string' || !sub || sub.length > 255)
      throw new UnauthorizedException('Invalid identity');
    // OAuth/ID tokens are intentionally discarded. Google APIs are not used.
    return sub;
  }
}
