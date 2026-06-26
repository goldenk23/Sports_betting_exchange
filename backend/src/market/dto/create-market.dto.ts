 import { IsString, IsNotEmpty, IsDateString, IsOptional, IsObject } from 'class-validator';
 import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

 export class CreateMarketDto {
    @ApiProperty({ example: 'Will India win the 2026 World Cup?', description: 'Market question/title' })
    @IsString()
    @IsNotEmpty()
    title: string;

    @ApiProperty({ example: 'Resolves YES if India wins the final.', description: 'Detailed market description' })
    @IsString()
    @IsNotEmpty()
    description: string;

    @ApiProperty({ example: 'sports', description: 'Market category' })
    @IsString()
    @IsNotEmpty()
    category: string;

    @ApiProperty({ example: '2026-07-01T00:00:00.000Z', description: 'ISO date when the market expires' })
    @IsDateString()
    expirationDate: string;

    @ApiPropertyOptional({ description: 'Optional arbitrary metadata', example: { source: 'manual' } })
    @IsOptional()
    @IsObject()
    metadata?: any;
 }