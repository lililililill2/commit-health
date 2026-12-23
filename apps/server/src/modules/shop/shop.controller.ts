import { Body, Controller, Get, Header, HttpCode, Param, Post, Put } from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { EquipDto, GiftDto, GiftIdDto, PurchaseDto } from './shop.dto.js';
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

  /** Puts an owned design on the room or takes it off, and returns the updated wallet. */
  @Put('room')
  @Header('Cache-Control', 'no-store')
  equip(@CurrentUser() user: SessionUser, @Body() input: EquipDto) {
    return this.shop.equip(user.id, input.itemId, input.on);
  }

  /** Unopened friend reminders and how many the user can still send today. */
  @Get('gifts')
  @Header('Cache-Control', 'no-store')
  gifts(@CurrentUser() user: SessionUser) {
    return this.shop.gifts(user.id);
  }

  /** Sends a friend a reminder; the system gives them the coins. */
  @Post('gifts')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  sendGift(@CurrentUser() user: SessionUser, @Body() input: GiftDto) {
    return this.shop.sendGift(user.id, input.friendId, input.message);
  }

  /** Opens a reminder and returns the updated wallet. */
  @Post('gifts/:id/claim')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  claimGift(@CurrentUser() user: SessionUser, @Param() { id }: GiftIdDto) {
    return this.shop.claimGift(user.id, id);
  }
}
