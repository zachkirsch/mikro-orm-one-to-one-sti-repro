# MikroORM: `@OneToOne` on STI subclasses generates incorrect unique constraint

## Problem

When multiple STI subclasses each declare `@OneToOne` to the same target entity, MikroORM generates a **unique constraint** on the shared FK column (`owner_id`) in the single STI table. This is wrong — different discriminator types should be able to reference the same target row.

```
create unique index `animal_owner_id_unique` on `animal` (`owner_id`);
```

## Setup

`Dog` and `Cat` both extend `Animal` via STI (single `animal` table, `type` discriminator). Both declare `@OneToOne` to `Owner`. An owner should be able to have both a Dog and a Cat, but the unique constraint on `animal.owner_id` prevents this.

## Reproduce

```bash
npm install
npm test
```

Both tests fail — `getCreateSchemaSQL()` and `getUpdateSchemaSQL()` both produce `animal_owner_id_unique`.

## Expected

The FK column should get a regular index, not a unique one. At the DB level, the relationship is effectively many-to-one (multiple `animal` rows can reference the same `owner`), even though each subclass conceptually has a one-to-one.
