# Contributing to HerLight

Thank you for your interest in contributing to HerLight.

## Getting Started

1. Fork the repository
2. Clone your fork and set up the development environment (see [DEPLOYMENT.md](DEPLOYMENT.md))
3. Create a feature branch from `main`
4. Make your changes
5. Run type checks and tests: `cd server && npx tsc --noEmit && pnpm test` (uses vitest)
6. Submit a pull request

## What We Need Help With

### High Priority
- **Provider implementations**: Twilio SMS, Firebase Push, Aliyun SMS/OSS, etc. (see [docs/provider-guide.md](docs/provider-guide.md))
- **Mobile app**: React Native screens and components (API-first — backend is ready)
- **Integration tests**: More API-level tests for companion and material help flows

### Medium Priority
- **i18n**: Multi-language support (admin panel is English-only)
- **Rate limiting**: Basic rate limiting middleware before public deployment
- **Admin panel**: Extend dashboard with charts, export, real-time updates

### Always Welcome
- Bug fixes
- Type safety improvements
- Performance optimizations
- Security improvements

## Code Style

- TypeScript strict mode
- Zod for runtime validation
- Prisma for database access
- Fastify for HTTP routing
- Import with `.js` extensions (Node.js ESM)

## Provider Implementation Guide

To add a new provider:

1. Implement the interface from `server/src/providers/interfaces/`
2. Add your implementation in the appropriate `server/src/providers/<type>/` directory
3. Register it in `server/src/providers/index.ts`
4. Add env variables to `.env.example`
5. Document in `docs/provider-guide.md`

## Pull Request Guidelines

- Keep PRs focused on a single change
- Include tests for new functionality
- Update documentation if behavior changes
- Do not include `.env` files or secrets

## License

By contributing, you agree that your contributions will be licensed under the Apache License 2.0.
