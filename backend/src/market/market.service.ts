import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Market } from './entities/market.entity';
import { CreateMarketDto } from './dto/create-market.dto';
import { ResolveMarketDto } from './dto/resolve-market.dto';

@Injectable()
export class MarketService {
    constructor(
        @InjectRepository(Market) //Tells NestJS: "Go find the TypeORM repository that was registered for the Market entity, and inject it here." This only works if TypeOrmModule.forFeature([Market]) is declared in the module.
        private marketRepository: Repository<Market>,
    ) {}

    /**
     *  create a new market
     */
    async create (createMarketDto: CreateMarketDto): Promise<Market> {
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
        if(market.status !== 'draft') {
            throw new BadRequestException(`Only markets in 'draft' status can be activated`);
        }
        market.status = 'active';
        return  await this.marketRepository.save(market);
    }

    /**
     * resolve the market by setting its resolution status and date
     */

    async resolve(id: string, resolveMarketDto: ResolveMarketDto): Promise<Market> {
        const market = await this.marketRepository.findOne({ where: { id }});
        if (!market) {
            throw new NotFoundException(`Market with id ${id} not found`);
        }
        market.status = 'resolved';
        market.isResolved = resolveMarketDto.winningOutcome === 'YES';
        market.resolutionDate = new Date();
        return await this.marketRepository.save(market);
    }
    /**
     * Find all active market
     * 
     */
    async findAllActive(): Promise<Market[]> {
        return await this.marketRepository.find({ where: { status: 'active' },order: { createdAt: 'DESC' } });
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
        if(market.status !== 'draft') {
            throw new BadRequestException(`Only markets in 'draft' status can be deleted`);
        }
        await this.marketRepository.delete(id);
    }
}