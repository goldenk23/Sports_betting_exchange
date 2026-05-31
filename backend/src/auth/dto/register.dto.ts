import { IsEmail, IsString, MinLength, MaxLength, Matches } from 'class-validator' ;
import { Transform } from 'class-transformer';

export class RegisterDto {
    @IsEmail({}, { message: 'Invalid email address' })
    @Transform(({ value}) => value.trim().toLowerCase())
    email: string;

    @IsString({message: 'Password must be a string'})
    @MinLength(8, {message: 'Password must be at least 8 characters long'})
    @MaxLength(20, {message: 'Password must be at most 20 characters long'})
    @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/, 
        {message: 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character'})
    password: string;

    @IsString({message: 'Username must be a string'})
    @MinLength(3, {message: 'Username must be at least 3 characters long'})
    @MaxLength(20, {message: 'Username must be at most 20 characters long'})
    @Transform(({ value}) => value.trim())
    username: string;
}