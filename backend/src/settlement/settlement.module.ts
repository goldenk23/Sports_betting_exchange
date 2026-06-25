import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Settlement } from './entities/settlement.entity';
import { Position } from '../position/entities/position.entity';
import { Order } from '../order/entities/order.entity';
import { SettlementService } from './settlement.service';
import { SettlementController } from './settlement.controller';
import { MarketModule } from '../market/market.module';
import { PositionModule } from '../position/position.module';
import { WalletModule } from '../wallet/wallet.module';
import { OrderModule } from '../order/order.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Settlement, Position, Order]),
    forwardRef(() => MarketModule),
    forwardRef(() => PositionModule),
    forwardRef(() => WalletModule),
    forwardRef(() => OrderModule),
  ],
  controllers: [SettlementController],
  providers: [SettlementService],
  exports: [SettlementService],
})
export class SettlementModule {}