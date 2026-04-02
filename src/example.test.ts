import 'reflect-metadata';
import type { Ref } from '@mikro-orm/core';
import {
  Entity,
  Enum,
  OneToOne,
  PrimaryKey,
  Property,
  ReflectMetadataProvider,
} from '@mikro-orm/decorators/legacy';
import { MikroORM } from '@mikro-orm/sqlite';

/**
 * Reproduction: STI table where multiple subclasses each declare @OneToOne
 * to the same target entity. Because STI maps all subclasses to a single
 * table, the FK column appears once. @OneToOne causes a UNIQUE constraint
 * on that column, but we need multiple rows (of different discriminator
 * types) to reference the same target.
 *
 * Scenario: Dog and Cat both extend Animal (STI). Both have a @OneToOne to
 * Owner. A single Owner can have both a Dog and a Cat — but the unique
 * constraint on `animal.owner_id` prevents this.
 */

@Entity()
class Owner {
  @PrimaryKey()
  id!: number;

  @Property()
  name!: string;

  @OneToOne(() => Dog, dog => dog.owner, { nullable: true })
  dog?: Ref<Dog>;

  @OneToOne(() => Cat, cat => cat.owner, { nullable: true })
  cat?: Ref<Cat>;
}

@Entity({
  discriminatorColumn: 'type',
  discriminatorMap: {
    dog: 'Dog',
    cat: 'Cat',
  },
  abstract: true,
})
abstract class Animal {
  @PrimaryKey()
  id!: number;

  @Enum()
  type!: string;

  @Property()
  name!: string;
}

@Entity()
class Dog extends Animal {
  @OneToOne(() => Owner, { ref: true, nullable: true, owner: true })
  owner?: Ref<Owner> | null;
}

@Entity()
class Cat extends Animal {
  @OneToOne(() => Owner, { ref: true, owner: true })
  owner!: Ref<Owner>;
}

let orm: MikroORM;

beforeAll(async () => {
  orm = await MikroORM.init({
    dbName: ':memory:',
    entities: [Owner, Animal, Dog, Cat],
    metadataProvider: ReflectMetadataProvider,
    debug: ['query', 'query-params'],
    allowGlobalContext: true,
  });
});

afterAll(async () => {
  await orm.close(true);
});

test('generated schema should not have a unique constraint on animal.owner_id', async () => {
  const sql = await orm.schema.getCreateSchemaSQL();
  console.log('--- Generated Schema ---');
  console.log(sql);

  // The unique index is wrong — owner_id should allow duplicates because
  // different STI subtypes (dog, cat) can reference the same Owner.
  expect(sql).not.toContain('animal_owner_id_unique');
});

test('schema update should not produce a unique constraint on animal.owner_id', async () => {
  const diff = await orm.schema.getUpdateSchemaSQL();
  console.log('--- Schema Update Diff ---');
  console.log(diff || '(empty — schema is up to date)');

  // After getCreateSchemaSQL already showed the problem, verify the
  // update path also reflects it by checking the full schema DDL again.
  const sql = await orm.schema.getCreateSchemaSQL();

  // The unique index is wrong — owner_id should allow duplicates because
  // different STI subtypes (dog, cat) can reference the same Owner.
  expect(sql).not.toContain('animal_owner_id_unique');
});
