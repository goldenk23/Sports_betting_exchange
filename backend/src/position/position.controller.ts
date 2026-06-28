import { Controller, Get, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { PositionService } from './position.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Positions')
@ApiBearerAuth('JWT-auth')
@Controller('positions')
@UseGuards(JwtAuthGuard)
export class PositionController {
  constructor(private readonly positionService: PositionService) {}

  @Get()
  async findUserPositions(@Request() req) {
    return this.positionService.getUserPositions(req.user.id);
  }

  @Get('market/:marketId')
  async findUserPositionsForMarket(@Request() req, @Param('marketId') marketId: string) {
    return this.positionService.getUserPositionForMarket(req.user.id, marketId);
  }
}