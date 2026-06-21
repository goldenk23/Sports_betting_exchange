import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { SettlementService } from './settlement.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('settlements')
@UseGuards(JwtAuthGuard)
export class SettlementController {
  constructor(private readonly settlementService: SettlementService) {}

  @Get('market/:marketId')
  async getSettlement(@Param('marketId') marketId: string) {
    return this.settlementService.getSettlement(marketId);
  }

  @Get()
  async getAllSettlements() {
    return this.settlementService.getAllSettlements();
  }
}