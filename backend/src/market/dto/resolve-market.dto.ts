import { IsEnum } from 'class-validator';

export class ResolveMarketDto {
  @IsEnum(['YES', 'NO'])
  winningOutcome: 'YES' | 'NO';
}