import { IsEmail, IsString, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
    @ApiProperty({ example: 'trader@example.com', description: 'Registered email address' })
    @IsEmail({}, { message: 'Email must be a valid email address' })
    @Transform(({ value }) => value.trim())
    email: string;

    @ApiProperty({ example: 'Passw0rd!', description: 'Account password' })
    @IsString()
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    password: string;
}