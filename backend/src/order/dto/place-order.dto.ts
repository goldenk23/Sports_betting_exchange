import { IsString, IsNumber, IsIn, Min, Max } from 'class-validator';
import { TRADING_CONSTANTS } from '../../common/constants';

export class PlaceOrderDto {
    @IsString()
    marketId: string;

    @IsString()
    @IsIn(['BUY', 'SELL'], { message: 'side must be either BUY or SELL' })
    side: string;

    @IsString()
    @IsIn(['YES', 'NO'], { message: 'contractType must be either YES or NO' })
    contractType: string;

    @IsNumber()
    @Min(TRADING_CONSTANTS.MIN_PRICE, { message: `price must be at least ${TRADING_CONSTANTS.MIN_PRICE}` })
    @Max(TRADING_CONSTANTS.MAX_PRICE, { message: `price must be at most ${TRADING_CONSTANTS.MAX_PRICE}` })
    price: number;

    @IsNumber()
    @Min(TRADING_CONSTANTS.MIN_ORDER_SIZE, { message: `quantity must be at least ${TRADING_CONSTANTS.MIN_ORDER_SIZE}` })
    @Max(TRADING_CONSTANTS.MAX_ORDER_SIZE, { message: `quantity must be at most ${TRADING_CONSTANTS.MAX_ORDER_SIZE}` })
    quantity: number;
}