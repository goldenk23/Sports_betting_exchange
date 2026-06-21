import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('Auth')
@Controller('auth') //base route for all auth-related endpoints (e.g., /auth/register, /auth/login)
export class AuthController {
    constructor(private authService: AuthService) {} //inject AuthService for handling business logic

    @Post('register') //POST /auth/register endpoint for user registration
    @HttpCode(HttpStatus.CREATED) //return 201 Created on successful registration
    async register(@Body() registerDto: RegisterDto) {
        return this.authService.register(registerDto);
    }

    @Post('login') //POST /auth/login endpoint for user login
    @HttpCode(HttpStatus.OK) //return 200 OK on successful login
    async login(@Body() loginDto: LoginDto) {
        return this.authService.login(loginDto);
    }
}