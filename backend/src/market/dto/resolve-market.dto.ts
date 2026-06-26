import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ResolveMarketDto {
  @ApiProperty({ enum: ['YES', 'NO'], example: 'YES', description: 'The winning outcome of the market' })
  @IsEnum(['YES', 'NO'])
  winningOutcome: 'YES' | 'NO';
}