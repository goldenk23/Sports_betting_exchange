import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from './entities/order.entity';
import { OrderService } from './order.service';
import { OrderController } from './order.controller';
import { MarketModule } from '../market/market.module';
import { WalletModule } from '../wallet/wallet.module';
import { TradeModule } from '../trade/trade.module';
import { PositionModule } from '../position/position.module';
import { MatchingEngine } from '../matching-engine/matching_engine';
import { PubSubService } from '../redis/pubsub.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order]),
    forwardRef(() => MarketModule),
    forwardRef(() => WalletModule),
    forwardRef(() => TradeModule),
    forwardRef(() => PositionModule),
  ],
  controllers: [OrderController],
  providers: [
    OrderService,
    {
      provide: 'ORDER_PLACEMENT_SERVICE',
      useExisting: OrderService,
    },
    {
      provide: 'MATCHING_ENGINE',
      useClass: MatchingEngine,
    },
    {
      provide: 'PUB_SUB_SERVICE',
      useClass: PubSubService,
    },
  ],
  exports: [OrderService, 'ORDER_PLACEMENT_SERVICE', 'MATCHING_ENGINE'],
})
export class OrderModule {}