  import { Module } from '@nestjs/common';
  import { TypeOrmModule } from '@nestjs/typeorm';
  import { MarketController } from './market.controller';
  import { MarketService } from './market.service';
  import { Market } from './entities/market.entity';

  @Module({
    imports: [
        TypeOrmModule.forFeature([Market]) // This registers the Market entity with TypeORM, allowing us to inject the repository for this entity into our service.
    ],
    controllers: [MarketController],
    providers: [MarketService],
    exports: [MarketService], // Exporting MarketService allows other modules to import MarketModule and use the MarketService for market-related operations, such as creating, activating, resolving, and deleting markets.
  })
  export class MarketModule {}