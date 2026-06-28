import { Controller, Get, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { TradeService } from './trade.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Trades')
@Controller('trades')
export class TradeController {
    constructor(private readonly tradeService: TradeService) {}

    @Get('market/:marketId')
    async findByMarket(
        @Param('marketId') marketId: string,
        @Query('limit') limit?: number
    ){
        return this.tradeService.findTradesByMarket(marketId, limit);
    }

    @Get( 'my-trades' )
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('JWT-auth')
    async findByUser(
        @Request() req,
        @Query('limit') limit?: number
    ){
        return this.tradeService.findTradesByUser(req.user.id, limit);
    }
}