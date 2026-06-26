import { IsNumber, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DepositDto {
    @ApiProperty({ example: 500, minimum: 1, maximum: 1000000, description: 'Amount to deposit' })
    @IsNumber()
    @Min(1, { message: 'Deposit amount must be at least 1' })
    @Max(1000000, { message: 'Deposit amount cannot exceed ₹1,000,000' })
    amount: number;
}