import { IsNumber, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class WithdrawDto {
  @ApiProperty({ example: 250, minimum: 1, maximum: 1000000, description: 'Amount to withdraw' })
  @IsNumber()
  @Min(1, { message: 'Minimum withdrawal is ₹1' })
  @Max(1000000, { message: 'Maximum withdrawal is ₹1,000,000' })
  amount: number;
}