import { IsString, Matches } from 'class-validator';

export class PurchaseDto {
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/)
  itemId!: string;
}
