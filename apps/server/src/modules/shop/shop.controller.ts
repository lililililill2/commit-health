import { Body, Controller, Get, Header, HttpCode, Post } from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { PurchaseDto } from './shop.dto.js';
import { ShopService } from './shop.service.js';

@Controller('shop')
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  /** Coins, today's earnings and owned items. */
  @Get('wallet')
  @Header('Cache-Control', 'no-store')
  wallet(@CurrentUser() user: SessionUser) {
    return this.shop.wallet(user.id);
  }

  /** Buys one item and returns the updated wallet. */
  @Post('purchases')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  purchase(@CurrentUser() user: SessionUser, @Body() input: PurchaseDto) {
    return this.shop.purchase(user.id, input.itemId);
  }
}
