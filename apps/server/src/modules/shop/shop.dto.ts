import { Transform } from 'class-transformer';
import { IsBoolean, IsString, IsUUID, Length, Matches } from 'class-validator';

export class PurchaseDto {
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/)
  itemId!: string;
}

export class EquipDto extends PurchaseDto {
  /** True puts it on the room, false takes it off. */
  @IsBoolean()
  on!: boolean;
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
