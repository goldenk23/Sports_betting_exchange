import { IsNumber, Min, Max } from 'class-validator';

export class DepositDto {
    @IsNumber()
    @Min(1, { message: 'Deposit amount must be at least 1' })
    @Max(1000000, { message: 'Deposit amount cannot exceed ₹1,000,000' })
    amount: number;
}