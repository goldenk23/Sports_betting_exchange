import { Injectable, NotFoundException, BadRequestException, Inject, forwardRef, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Market } from './entities/market.entity';
import { CreateMarketDto } from './dto/create-market.dto';
import { ResolveMarketDto } from './dto/resolve-market.dto';
import { SettlementService } from '../settlement/settlement.service';

@Injectable()
export class MarketService {
    private readonly logger = new Logger(MarketService.name);

    constructor(
        @InjectRepository(Market) //Tells NestJS: "Go find the TypeORM repository that was registered for the Market entity, and inject it here." This only works if TypeOrmModule.forFeature([Market]) is declared in the module. It helps communicate with database without writing sql queries directly, and provides methods like save, find, findOne, delete, etc. to perform CRUD operations on the Market entity.
        private marketRepository: Repository<Market>,
        @Inject(forwardRef(() => SettlementService))
        private settlementService: SettlementService,
    ) { }

    /**
     *  create a new market
     */
    async create(createMarketDto: CreateMarketDto): Promise<Market> {
        const market = this.marketRepository.create({
            ...createMarketDto,// spread operator copies all properties from createMarketDto into the new market object
            status: 'draft', // default status for new markets
            totalVolume: 0, // initialize total volume to 0
            totalLiquidity: 0, // initialize total liquidity to 0
        });
        return await this.marketRepository.save(market);
    }

    /**
     * activate the market by changing its status to 'active'
     */

    async activate(id: string): Promise<Market> {
        const market = await this.marketRepository.findOne({ where: { id } });
        if (!market) {
            throw new NotFoundException(`Market with id ${id} not found`);
        }
        if (market.status !== 'draft') {
            throw new BadRequestException(`Only markets in 'draft' status can be activated`);
        }
        market.status = 'active';
        return await this.marketRepository.save(market);
    }

    /**
     * resolve the market by setting its resolution status and date
     */

    async resolve(id: string, resolveMarketDto: ResolveMarketDto): Promise<Market> {
        const market = await this.marketRepository.findOne({ where: { id } });

        if (!market) {
            throw new NotFoundException(`Market with id ${id} not found`);
        }
        if (market.status === 'RESOLVED') {
            throw new BadRequestException(`Market with id ${id} is already resolved`);
        }

        market.status = 'RESOLVED';
        const resolutionBool = resolveMarketDto.winningOutcome === 'YES';
        market.isResolved = resolutionBool;
        market.resolutionDate = new Date();

        const savedMarket = await this.marketRepository.save(market);

        // Trigger the settlement process
        try {
            await this.settlementService.settleMarket(id, resolutionBool);
        } catch (err) {
            const error = err as Error;
            this.logger.error(`Settlement failed for market ${id}: ${error.message}`);
            throw error;
        }

        return savedMarket;
    }
    /**
     * Find all active market
     * 
     */
    async findAllActive(): Promise<Market[]> {
        return await this.marketRepository.find({ where: { status: 'active' }, order: { createdAt: 'DESC' } });
    }

    /**
     * Find all market with optional status filter
     * this is used for admin to view all markets regardless of their status, and optionally filter by status (e.g., 'draft', 'active', 'resolved')
     */
    async findAll(status?: string): Promise<Market[]> {
        const query = this.marketRepository.createQueryBuilder('market');
        if (status) {
            query.where('market.status = :status', { status });
        }
        query.orderBy('market.createdAt', 'DESC');
        return await query.getMany();
    }

    /**
     * find one market by id
     */
    async findOne(id: string): Promise<Market> {
        const market = await this.marketRepository.findOne({ where: { id } });
        if (!market) {
            throw new NotFoundException(`Market with id ${id} not found`);
        }
        return market;
    }

    /**
     * update market stats, called after a trade is executed to update the last trade price, total volume
     */

    async updateStatus(id: string, lastTradePrice: number, volume: number): Promise<Market> {
        const market = await this.marketRepository.findOne({ where: { id } });

        market.lastTradePrice = lastTradePrice;
        market.totalVolume = Number(market.totalVolume) + Number(volume);
        return await this.marketRepository.save(market);
    }

    /**
     * Delete a market by id, only allowed for markets in 'draft' status to prevent accidental deletion of active or resolved markets
     */
    async delete(id: string): Promise<void> {
        const market = await this.marketRepository.findOne({ where: { id } });
        if (market.status !== 'draft') {
            throw new BadRequestException(`Only markets in 'draft' status can be deleted`);
        }
        await this.marketRepository.delete(id);
    }
}