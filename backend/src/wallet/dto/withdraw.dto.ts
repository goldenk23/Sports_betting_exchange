import { IsNumber, Min, Max } from 'class-validator';

export class WithdrawDto {
  @IsNumber()
  @Min(1, { message: 'Minimum withdrawal is ₹1' })
  @Max(1000000, { message: 'Maximum withdrawal is ₹1,000,000' })
  amount: number;
}