import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';

import { CurrentUser, type SessionUser } from '../../auth/auth-context.js';
import { RequestFriendDto } from './friends.dto.js';
import { FriendsService } from './friends.service.js';

@Controller('friends')
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: SessionUser) {
    return this.friends.list(user.id);
  }

  @Get('village')
  @Header('Cache-Control', 'no-store')
  village(
    @CurrentUser() user: SessionUser,
    @Query('town', new DefaultValuePipe(0), ParseIntPipe) town: number,
  ) {
    return this.friends.village(user.id, town);
  }

  @Get('village/:nickname/room')
  @Header('Cache-Control', 'no-store')
  neighbourRoom(@CurrentUser() user: SessionUser, @Param('nickname') nickname: string) {
    return this.friends.neighbourRoom(user.id, nickname);
  }

  @Get(':id/room')
  @Header('Cache-Control', 'no-store')
  room(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.friends.room(user.id, id);
  }

  @Post('requests')
  @Header('Cache-Control', 'no-store')
  request(@CurrentUser() user: SessionUser, @Body() input: RequestFriendDto) {
    return this.friends.request(user.id, input.nickname);
  }

  @Post('requests/:id/accept')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  accept(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.friends.accept(user.id, id);
  }

  /** Declines or cancels a request, or ends a friendship. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: SessionUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.friends.remove(user.id, id);
  }
}
