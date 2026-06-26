import { IsEmail, IsString, MinLength, MaxLength, Matches } from 'class-validator' ;
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterDto {
    @ApiProperty({ example: 'trader@example.com', description: 'User email address' })
    @IsEmail({}, { message: 'Invalid email address' })
    @Transform(({ value}) => value.trim().toLowerCase())
    email: string;

    @ApiProperty({ example: 'Passw0rd!', description: '8-20 chars, must include upper, lower, number, and special character' })
    @IsString({message: 'Password must be a string'})
    @MinLength(8, {message: 'Password must be at least 8 characters long'})
    @MaxLength(20, {message: 'Password must be at most 20 characters long'})
    @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/, 
        {message: 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'})
    password: string;

    @ApiProperty({ example: 'trader01', description: 'Display name, 3-20 characters' })
    @IsString({message: 'Username must be a string'})
    @MinLength(3, {message: 'Username must be at least 3 characters long'})
    @MaxLength(20, {message: 'Username must be at most 20 characters long'})
    @Transform(({ value}) => value.trim())
    username: string;
}