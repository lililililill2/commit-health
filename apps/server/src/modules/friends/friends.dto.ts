import { IsString, Matches } from 'class-validator';

import { NICKNAME_PATTERN } from '../profile/profile.dto.js';

export class RequestFriendDto {
  @IsString()
  @Matches(NICKNAME_PATTERN)
  nickname!: string;
}
