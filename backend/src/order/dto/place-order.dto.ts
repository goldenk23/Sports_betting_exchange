import { IsString, IsNumber, IsIn, Min, Max } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { TRADING_CONSTANTS } from '../../common/constants';

export class PlaceOrderDto {
    @ApiProperty({ example: 'b3f1c2d4-...', description: 'ID of the market to trade in' })
    @IsString()
    marketId: string;

    @ApiProperty({ enum: ['BUY', 'SELL'], example: 'BUY', description: 'Order side' })
    @IsString()
    @IsIn(['BUY', 'SELL'], { message: 'side must be either BUY or SELL' })
    side: string;

    @ApiProperty({ enum: ['YES', 'NO'], example: 'YES', description: 'Contract type' })
    @IsString()
    @IsIn(['YES', 'NO'], { message: 'contractType must be either YES or NO' })
    contractType: string;

    @ApiProperty({ example: 63, minimum: TRADING_CONSTANTS.MIN_PRICE, maximum: TRADING_CONSTANTS.MAX_PRICE, description: 'Price per contract' })
    @IsNumber()
    @Min(TRADING_CONSTANTS.MIN_PRICE, { message: `price must be at least ${TRADING_CONSTANTS.MIN_PRICE}` })
    @Max(TRADING_CONSTANTS.MAX_PRICE, { message: `price must be at most ${TRADING_CONSTANTS.MAX_PRICE}` })
    price: number;

    @ApiProperty({ example: 10, minimum: TRADING_CONSTANTS.MIN_ORDER_SIZE, maximum: TRADING_CONSTANTS.MAX_ORDER_SIZE, description: 'Number of contracts' })
    @IsNumber()
    @Min(TRADING_CONSTANTS.MIN_ORDER_SIZE, { message: `quantity must be at least ${TRADING_CONSTANTS.MIN_ORDER_SIZE}` })
    @Max(TRADING_CONSTANTS.MAX_ORDER_SIZE, { message: `quantity must be at most ${TRADING_CONSTANTS.MAX_ORDER_SIZE}` })
    quantity: number;
}