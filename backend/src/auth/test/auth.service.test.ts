import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../auth.service';

jest.mock('bcrypt');
const mockedBcrypt = bcrypt as jest.Mocked<typeof bcrypt>;

/**
 * Unit tests for AuthService: registration (dup-email guard, password hashing,
 * wallet creation, token issue) and login (credential validation). bcrypt is
 * mocked so no real hashing runs.
 */

function makeService() {
  const userRepository: any = {
    findOne: jest.fn(),
    create: jest.fn((data: any) => ({ id: 'user-1', ...data })),
    save: jest.fn(async (u: any) => u),
  };
  const walletRepository: any = {
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (w: any) => w),
  };
  const jwtService: any = { sign: jest.fn().mockReturnValue('signed-token') };
  const configService: any = { get: jest.fn().mockReturnValue('') }; // no admin emails
  const dataSource: any = {};
  const service = new AuthService(userRepository, walletRepository, jwtService, configService, dataSource);
  return { service, userRepository, walletRepository, jwtService };
}

describe('AuthService', () => {
  describe('register', () => {
    it('hashes the password, creates a wallet and returns a token without the password', async () => {
      const { service, userRepository, walletRepository, jwtService } = makeService();
      userRepository.findOne.mockResolvedValue(null);
      mockedBcrypt.hash.mockResolvedValue('hashed-pw' as never);

      const result = await service.register({ email: 'a@b.com', password: 'pw', username: 'alice' } as any);

      expect(mockedBcrypt.hash).toHaveBeenCalledWith('pw', 12);
      expect(userRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'a@b.com', password: 'hashed-pw', name: 'alice' }),
      );
      expect(walletRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1', balance: 0, lockedBalance: 0 }),
      );
      expect(result.token).toBe('signed-token');
      expect(result.user).not.toHaveProperty('password');
      expect(jwtService.sign).toHaveBeenCalled();
    });

    it('rejects a duplicate email', async () => {
      const { service, userRepository } = makeService();
      userRepository.findOne.mockResolvedValue({ id: 'existing' });
      await expect(
        service.register({ email: 'a@b.com', password: 'pw', username: 'alice' } as any),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('returns a token for valid credentials', async () => {
      const { service, userRepository } = makeService();
      userRepository.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com', name: 'alice', password: 'hashed' });
      mockedBcrypt.compare.mockResolvedValue(true as never);

      const result = await service.login({ email: 'a@b.com', password: 'pw' } as any);
      expect(result.token).toBe('signed-token');
      expect(result.user).not.toHaveProperty('password');
    });

    it('rejects an unknown email', async () => {
      const { service, userRepository } = makeService();
      userRepository.findOne.mockResolvedValue(null);
      await expect(service.login({ email: 'x@y.com', password: 'pw' } as any)).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a wrong password', async () => {
      const { service, userRepository } = makeService();
      userRepository.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com', name: 'alice', password: 'hashed' });
      mockedBcrypt.compare.mockResolvedValue(false as never);
      await expect(service.login({ email: 'a@b.com', password: 'bad' } as any)).rejects.toThrow(UnauthorizedException);
    });
  });
});
