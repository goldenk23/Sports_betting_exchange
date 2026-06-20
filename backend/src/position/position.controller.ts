import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { PositionService } from './position.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('positions')
@UseGuards(JwtAuthGuard)
export class PositionController {
  constructor(private readonly positionService: PositionService) {}

  @Get()
  async findUserPositions(@Request() req) {
    return this.positionService.getUserPositions(req.user.id);
  }
}