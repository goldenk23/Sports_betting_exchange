import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { MarketService } from './market.service';
import { CreateMarketDto } from './dto/create-market.dto';
import { ResolveMarketDto } from './dto/resolve-market.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';

@ApiTags('Markets')
@Controller('markets')
export class MarketController {
    constructor(private readonly marketService: MarketService) {} 

    @Post()
    @UseGuards(JwtAuthGuard, AdminGuard)
    @ApiBearerAuth('JWT-auth')
    async create(@Body() createMarketDto: CreateMarketDto) {
        return await this.marketService.create(createMarketDto);
    }

    @Get()
    @ApiQuery({ name: 'status', required: false, description: 'Filter by market status (draft, active, resolved)' })
    async findAll( @Query('status') status?: string) {
        return await this.marketService.findAll(status);
    }

    @Get(':id')
    async findOne(@Param('id') id: string) {
        return await this.marketService.findOne(id);
    }

    @Patch(':id/activate')
    @UseGuards(JwtAuthGuard, AdminGuard)
    @ApiBearerAuth('JWT-auth')
    async activate(@Param('id') id: string) {
        return await this.marketService.activate(id);
    }

    @Patch(':id/resolve')
    @UseGuards(JwtAuthGuard, AdminGuard)
    @ApiBearerAuth('JWT-auth')
    async resolve(@Param('id') id: string, @Body() resolveMarketDto: ResolveMarketDto) {
        return await this.marketService.resolve(id, resolveMarketDto);
    }
    @Delete(':id')
    @UseGuards(JwtAuthGuard, AdminGuard)
    @ApiBearerAuth('JWT-auth')
    async delete(@Param('id') id: string) {
        return this.marketService.delete(id);
    }
}