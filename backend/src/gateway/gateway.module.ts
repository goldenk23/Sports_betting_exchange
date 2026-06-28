import { Module, forwardRef } from '@nestjs/common';
import { MarketGateway } from './market.gateway';
import { AuthModule } from '../auth/auth.module';
import { OrderModule } from '../order/order.module';

@Module({
  imports: [AuthModule, forwardRef(() => OrderModule)],
  providers: [MarketGateway],
  exports: [MarketGateway],
})
export class GatewayModule {}