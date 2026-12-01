# December 2026 monthly content — reticle collection

## Selection

The live `dev` branch is the active content-development branch. `main` and `dev` are still divergent because `main` contains the stable-release merge while `dev` carries the ongoing content and gameplay work; previous release PRs explicitly used the tested `dev` tree as the content source. Existing open PRs #23 and #24 are gameplay changes, so this monthly PR avoids those files.

The previous monthly content PR (#14) added four nameplates. The next cosmetic track is therefore four hipfire reticles to add variety without changing ADS/scope reticles, weapon stats, or gameplay.

## Inventory

Before this PR:
- Reticle designs: 10 total (2 free + 8 paid)
- Credit reticles: 4
- Career Token reticles: 4

After this PR:
- Reticle designs: 14 total (2 free + 12 paid)
- Credit reticles: 6
- Career Token reticles: 6

## Added

- Sentinel Brackets — Career Token, 1
- Meteor Trail — Credits, 3,600
- Lockstep — Career Token, 2
- Flux Arc — Credits, 4,200

All four are cosmetic hipfire overlays only. Classic Cross, Precision Dot, and the global colour/size controls remain free. Existing ADS/scope reticles and the active loadout ownership/equip path are unchanged.

## Validation

The change is additive to the existing `COSMETICS` and authoritative `SHOP_ITEMS` catalogs. No new currency, persistence field, renderer path, or entitlement is introduced.

Connector limitations: local Bun execution was not available in this run, so `bun run content:validate`, `bun run typecheck`, `bun run test:smoke`, and `bun run build` were not executed here. CI should run the repository's normal `dev` validation workflow before merge.
