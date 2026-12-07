# Dhafra EcoWatch

**From a one-minute report to a verified clean-up, and data that prevents the next one.**

Tatweer Hackathon Edition 2, Track 1: Environment. Team Fomy.

Camels in Al Dhafra die from eating plastic left at desert camps. Dhafra EcoWatch lets anyone report waste with a live photo in under a minute, lets a named responder clean it up and verify it with a before/after photo, and turns every confirmed report into data on where waste builds up.

> Status: in active development (build phase 1 to 19 December 2026). See `docs/spec.md` for the full specification and `docs/decisions.md` for decisions taken during the build.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in your own keys
npm run dev
```

## Test

```bash
npm run lint
npm run typecheck
npm test
```

## Licence

MIT. See `LICENSE`.
