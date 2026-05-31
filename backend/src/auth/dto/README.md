# What is DTO?

DTO stands for **Data Transfer Object**.

## Purpose

DTO is a class used to define:

- What data is expected to be sent in a request
- How the data should be validated

---

## JWT Strategy

**Reference:** [NestJS Passport Documentation](https://docs.nestjs.com/recipes/passport?utm_source=chatgpt.com)

### 🎯 Engineering Decision: Why Passport.js?

#### ✅ Chosen: Passport.js (Industry Standard)

- Battle-tested by Netflix, Uber, PayPal
- Native NestJS integration with Guards
- Strategy pattern - easy to add OAuth/2FA later
- Handles edge cases (expiration, signature verification)
- Less boilerplate than manual JWT

#### ❌ Not Chosen: Manual jsonwebtoken

- Requires custom guards and middleware
- Reinvents the wheel
- More code, more bugs

#### ❌ Not Chosen: Auth0/Clerk

- Vendor lock-in + monthly costs
- Overkill for portfolio/learning project

### 📝 Interview Answer

> "I used Passport.js because it's the industry standard for Node.js auth, integrates seamlessly with NestJS guards, and follows the strategy pattern which makes it easy to extend with OAuth or other auth methods later. It's production-ready and handles security edge cases out of the box." 