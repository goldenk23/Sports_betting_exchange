import { Injectable, UnauthorizedException, ConflictException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../user/entities/user.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Wallet } from '../wallet/entities/wallet.entity';
import { roleForEmail, Role } from './admin.util';

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);//logger for debugging and monitoring

    constructor(
        @InjectRepository(User) private userRepository: Repository<User>,//inject User repository for database 
        @InjectRepository(Wallet) private walletRepository: Repository<Wallet>,//inject Wallet repository for database operations related to wallet
        private jwtService: JwtService,//inject JWT service for token 
        private configService: ConfigService,//inject config for ADMIN_EMAILS allow-list
        private dataSource: DataSource,//inject DataSource for transaction management
    ) {}

    /** Admin role is derived from the ADMIN_EMAILS env allow-list, never self-selected. */
    roleFor(email: string): Role {
        return roleForEmail(email, this.configService);
    }

    async register(registerDto: RegisterDto){
        const { email, password, username } = registerDto;

        // Check if user with the same email already exists
        const existingUser = await this.userRepository.findOne({where: { email }});
        if(existingUser){
            throw new ConflictException('Email already in use');
        }
        // Hash the password before saving to database
        const hashedPassword = await bcrypt.hash(password, 12);

        // Create new user entity
        const newUser = this.userRepository.create({
            email,
            password: hashedPassword,
            name: username,
        });
        await this.userRepository.save(newUser);
        this.logger.log(`User registered with email: ${email}`);//log registration event

        // Create a new wallet for the user
        const newWallet = this.walletRepository.create({
            userId: newUser.id,
            balance: 0, // Initial balance
            lockedBalance: 0, // Initial locked balance
        });
        await this.walletRepository.save(newWallet);
        this.logger.log(`Wallet created for user with email: ${email}`);//log wallet creation event
        
        const role = this.roleFor(newUser.email);
        const token = this.jwtService.sign({ sub: newUser.id,
            email: newUser.email,
            name: newUser.name,
            role,
        });
        const { password: _, ...userWithoutPassword } = newUser;//exclude password from response
        return { token, user: { ...userWithoutPassword, role } };
    }

    async login(loginDto: LoginDto){
        const { email, password } = loginDto;

        const user = await this.userRepository.findOne({ where: { email } });
        if(!user){
            throw new UnauthorizedException('Invalid credentials');
        }
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if(!isPasswordValid){
            throw new UnauthorizedException('Invalid credentials');
        }
        const role = this.roleFor(user.email);
        const token = this.jwtService.sign({
            sub: user.id,
            email: user.email,
            name: user.name,
            role,
        });
        const {password:_, ...userWithoutPassword} = user;//exclude password from response
        return { token, user: { ...userWithoutPassword, role } };
    }
}