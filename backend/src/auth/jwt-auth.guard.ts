/**
 * JWT Authentication Guard
 * 
 * RELATIONSHIP WITH JwtStrategy:
 *   - JwtStrategy (jwt.strategy.ts) = Defines HOW to authenticate (the logic)
 *   - JwtAuthGuard (this file) = Defines WHERE to authenticate (which routes)
 * 
 * Think of it like:
 *   - JwtStrategy = Recipe for checking ID cards
 *   - JwtAuthGuard = Bouncer who uses that recipe at the door
 * 
 * WHAT THIS ADDS ON TOP OF JwtStrategy:
 *   - Provides a decorator you can attach to routes: @UseGuards(JwtAuthGuard)
 *   - Intercepts requests BEFORE they reach your route handler
 *   - Can be extended to add custom logic (skip auth for certain routes, handle WebSockets, etc.)
 *   - Without this, you'd have to use @UseGuards(AuthGuard('jwt')) everywhere (less clean)
 * 
 * Usage:
 *   @UseGuards(JwtAuthGuard)
 *   @Get('protected-route')
 *   myProtectedRoute(@Request() req) { 
 *     console.log(req.user); // User from JwtStrategy.validate()
 *   }
 * 
 * Flow:
 *   Request → JwtAuthGuard.canActivate() → JwtStrategy.validate() → req.user set → Route handler
 */

import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  // This method runs before the route handler
  // Returns true = allow access, false = block access
  canActivate(context: ExecutionContext) {
    // Call the parent AuthGuard which triggers JwtStrategy
    return super.canActivate(context);
  }
}