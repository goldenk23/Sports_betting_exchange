import { Module } from '@nestjs/common';
import { MarketGateway } from './market.gateway';
import { AuthModule } from '../auth/auth.module';
import { OrderModule } from '../order/order.module';

@Module({
  imports: [AuthModule, OrderModule],
  providers: [MarketGateway],
  exports: [MarketGateway],
})
export class GatewayModule {}