import { Controller, Get, Post, Body, UseGuards, Request } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { WalletService } from './wallet.service';
import { DepositDto } from './dto/deposit.dto';
import { WithdrawDto } from './dto/withdraw.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Wallet')
@ApiBearerAuth('JWT-auth')
@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
    constructor(private readonly walletService: WalletService) {}

    @Get()
    async getWallet(@Request() req) {
        return this.walletService.getWallet(req.user.id);
    }

    @Post('deposit')
    @Throttle({default : { limit : 10, ttl : 60}})// Limit to 10 requests per 60 seconds
    async deposit(@Request() req, @Body() depositDto: DepositDto) {
        return this.walletService.deposit(req.user.id, depositDto.amount);
    }
    @Post('withdraw')
    @Throttle({default : { limit : 10, ttl : 60}})// Limit to 10 requests per 60 seconds
    async withdraw(@Request() req, @Body() withdrawDto: WithdrawDto) {
        return this.walletService.withdraw(req.user.id, withdrawDto.amount);
    }
    @Get('transactions')
    async getTransactions(@Request() req) {
        return this.walletService.getTransactions(req.user.id);
    }
}