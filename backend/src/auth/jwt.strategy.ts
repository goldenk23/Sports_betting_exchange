/***
 * This file implements JWT Authentication strategy using Passport.js in a NestJS application.

****Full flow:
Request arrives
    ↓
JWT extracted from header
    ↓
Token verified using JWT_SECRET
    ↓
Payload decoded
    ↓
validate(payload) runs
    ↓
User searched in DB
    ↓
User attached to req.user
    ↓
Route handler executes
 */
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';//connect passport.js to NestJS
import { ExtractJwt, Strategy } from 'passport-jwt';//import JWT strategy and helper to extract token
import { ConfigService } from '@nestjs/config';//import config service to access environment variables
import { InjectRepository } from '@nestjs/typeorm';//for database access
import { Repository } from 'typeorm';//import TypeORM repository for database operations
import { User } from '../user/entities/user.entity';//import User entity

@Injectable()//mark class as injectable for NestJS dependency injection
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(
        private ConfigService: ConfigService,
        @InjectRepository(User) private userRepository: Repository<User>,//inject User repository for database access
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),//configure strategy to extract JWT from Authorization header
            ignoreExpiration: false,//do not ignore token expiration
            secretOrKey: ConfigService.get<string>('JWT_SECRET'),//get secret key from environment variables
        });
    }
    async validate(payload: any) {
        const user = await this.userRepository.findOne({ where: { id: payload.sub } });//find user in database using ID from token payload
        if (!user) {
            throw new UnauthorizedException();
        }
        return user;
    }
}