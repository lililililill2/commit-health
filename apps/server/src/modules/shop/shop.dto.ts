import { Transform } from 'class-transformer';
import { IsString, IsUUID, Length, Matches } from 'class-validator';

export class PurchaseDto {
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/)
  itemId!: string;
}

export class GiftDto {
  @IsUUID()
  friendId!: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 40)
  message!: string;
}

export class GiftIdDto {
  @IsUUID()
  id!: string;
}
