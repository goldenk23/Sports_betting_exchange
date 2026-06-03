 import { IsString, IsNotEmpty, IsDateString, IsOptional, IsObject } from 'class-validator';

 export class CreateMarketDto {
    @IsString()
    @IsNotEmpty()
    title: string;

    @IsString()
    @IsNotEmpty()
    description: string;

    @IsString()
    @IsNotEmpty()
    category: string;

    @IsDateString()
    expirationDate: string;

    @IsOptional()
    @IsObject()
    metadata?: any;
 }