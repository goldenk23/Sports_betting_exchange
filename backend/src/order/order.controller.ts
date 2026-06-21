import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Delete,
    Query,
    UseGuards,
    Request,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { OrderService } from './order.service';
import { PlaceOrderDto } from './dto/place-order.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@ApiTags('Orders')
@Controller('orders')
export class OrderController {
    constructor(private readonly orderService: OrderService) {}

    @Post()
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('JWT-auth')
    async placeOrder(@Request() req, @Body() placeOrderDto: PlaceOrderDto) {
        return await this.orderService.placeOrder(req.user.id, placeOrderDto);
    }

    @Get('my-orders')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('JWT-auth')
    @ApiQuery({ name: 'marketId', required: false, description: 'Filter by market ID' })
    async findUserOrders(@Request() req, @Query('marketId') marketId?: string) {
        return await this.orderService.findUserOrders(req.user.id, marketId);
    }

    @Get(':id')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('JWT-auth')
    async findOne(@Param('id') id: string) {
        return await this.orderService.findOne(id);
    }

    @Delete(':id')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('JWT-auth')
    async cancelOrder(@Request() req, @Param('id') id: string) {
        return await this.orderService.cancleOrder(req.user.id, id);
    }
}
