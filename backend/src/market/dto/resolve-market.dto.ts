import { IsBoolean } from 'class-validator';

export class ResolveMarketDto {
  @IsBoolean()
  resolution: boolean;
}