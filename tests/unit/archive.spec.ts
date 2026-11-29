import { expect, test } from '@playwright/test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import type { CustomField } from '../../src/data/types';
import {
  ARCHIVE_FORMAT,
  ARCHIVE_VERSION,
  ArchiveError,
  archiveFileName,
  buildArchive,
  parseArchive,
} from '../../src/lib/archive';
import { fakeImage, makeArchive, makeCollection, makeItem } from '../support/fixtures';

/**
 * Builds a ZIP whose collection.json is the given value.
 * @param manifest The value to store as collection.json.
 * @param extra Other files to add, by path.
 * @returns The ZIP's bytes.
 */
function zipWithManifest(manifest: unknown, extra: Record<string, Uint8Array> = {}): Uint8Array {
  return zipSync({ 'collection.json': strToU8(JSON.stringify(manifest)), ...extra });
}

/**
 * Builds a minimal valid collection.json.
 * @param overrides Top-level fields to change.
 * @returns The manifest object.
 */
function manifest(overrides: Record<string, unknown> = {}) {
  return {
    format: ARCHIVE_FORMAT,
    version: ARCHIVE_VERSION,
    exportedAt: 1,
    collection: { id: 'col-1', name: 'Cards', image: null, createdAt: 1, updatedAt: 1 },
    items: [],
    ...overrides,
  };
}

test.describe('collection archive', () => {
  test('round-trips a collection with items and photos', () => {
    const archive = makeArchive(
      makeCollection({ imageId: 'img-c' }),
      [
        makeItem('a', { title: 'Charizard', description: 'Holo', imageId: 'img-a' }),
        makeItem('b', { title: 'Pikachu' }),
      ],
      { 'img-c': fakeImage(1), 'img-a': fakeImage(2) },
    );

    const parsed = parseArchive(buildArchive(archive));

    expect(parsed.collection).toEqual(archive.collection);
    expect(parsed.items).toEqual(archive.items);
    expect([...parsed.images.keys()].sort()).toEqual(['img-a', 'img-c']);
    expect(parsed.images.get('img-a')).toEqual(fakeImage(2));
  });

  test('stores collection.json and an images folder', () => {
    const bytes = buildArchive(
      makeArchive(makeCollection(), [makeItem('a', { imageId: 'img-a' })], { 'img-a': fakeImage(3) }),
    );
    const files = unzipSync(bytes);

    expect(Object.keys(files).sort()).toEqual(['collection.json', 'images/img-a.jpg']);
    const json = JSON.parse(strFromU8(files['collection.json']));
    expect(json.format).toBe(ARCHIVE_FORMAT);
    expect(json.version).toBe(ARCHIVE_VERSION);
    expect(json.items[0].image).toBe('images/img-a.jpg');
  });

  test('refuses to export when a referenced photo is missing', () => {
    const archive = makeArchive(makeCollection(), [makeItem('a', { imageId: 'gone' })]);
    expect(() => buildArchive(archive)).toThrow(ArchiveError);
  });

  test('rejects a file that is not a ZIP', () => {
    expect(() => parseArchive(strToU8('hello'))).toThrow(/not a collection file/);
  });

  test('rejects a ZIP without collection.json', () => {
    expect(() => parseArchive(zipSync({ 'other.txt': strToU8('x') }))).toThrow(/not a collection file/);
  });

  test('rejects a different format', () => {
    expect(() => parseArchive(zipWithManifest(manifest({ format: 'something-else' })))).toThrow(
      /not a collection file/,
    );
  });

  test('rejects files from a newer version', () => {
    expect(() => parseArchive(zipWithManifest(manifest({ version: ARCHIVE_VERSION + 1 })))).toThrow(/newer version/);
  });

  test('round-trips custom fields and their values, including image fields', () => {
    const fields: CustomField[] = [
      { id: 'f-year', name: 'Year', type: 'number' },
      { id: 'f-notes', name: 'Notes', type: 'multiLineText' },
      { id: 'f-signed', name: 'Signed', type: 'boolean' },
      { id: 'f-back', name: 'Back', type: 'image' },
    ];
    const archive = makeArchive(
      makeCollection({ fields }),
      [
        makeItem('a', { values: { 'f-year': 1999, 'f-notes': 'Line 1\nLine 2', 'f-signed': true, 'f-back': 'img-back' } }),
        makeItem('b'),
      ],
      { 'img-back': fakeImage(4) },
    );

    const bytes = buildArchive(archive);
    const parsed = parseArchive(bytes);

    expect(parsed.collection.fields).toEqual(fields);
    expect(parsed.items).toEqual(archive.items);
    expect(parsed.images.get('img-back')).toEqual(fakeImage(4));
    const json = JSON.parse(strFromU8(unzipSync(bytes)['collection.json']));
    expect(json.items[0].values['f-back']).toBe('images/img-back.jpg');
  });

  test('reads a file without field lists or values as having none', () => {
    const items = [{ id: 'a', title: 'A', description: null, image: null, createdAt: 1, updatedAt: 1 }];
    const parsed = parseArchive(zipWithManifest(manifest({ items })));
    expect(parsed.collection.fields).toEqual([]);
    expect(parsed.items[0].values).toEqual({});
  });

  test('rejects invalid fields and values, and drops values of unknown fields', () => {
    const collection = (fields: unknown) => ({ ...manifest().collection, fields });
    const item = { id: 'a', title: 'A', description: null, image: null, createdAt: 1, updatedAt: 1 };
    const year = { id: 'f-year', name: 'Year', type: 'number' };

    expect(() => parseArchive(zipWithManifest(manifest({ collection: collection([{ ...year, type: 'colour' }]) })))).toThrow(
      /unknown type/,
    );
    expect(() =>
      parseArchive(zipWithManifest(manifest({ collection: collection([year, { ...year, id: 'f-2', name: 'year' }]) }))),
    ).toThrow(/appears twice/);
    expect(() =>
      parseArchive(
        zipWithManifest(manifest({ collection: collection([year]), items: [{ ...item, values: { 'f-year': 'old' } }] })),
      ),
    ).toThrow(/value of "Year" in item 1/);

    const parsed = parseArchive(
      zipWithManifest(
        manifest({ collection: collection([year]), items: [{ ...item, values: { 'f-year': 7, 'f-gone': 'x' } }] }),
      ),
    );
    expect(parsed.items[0].values).toEqual({ 'f-year': 7 });
  });

  test('rejects an item whose photo is not in the ZIP', () => {
    const items = [{ id: 'a', title: 'A', description: null, image: 'images/a.jpg', createdAt: 1, updatedAt: 1 }];
    expect(() => parseArchive(zipWithManifest(manifest({ items })))).toThrow(/photo for item 1 is missing/);
  });

  test('rejects photo paths outside the images folder', () => {
    const items = [{ id: 'a', title: 'A', description: null, image: '../evil.jpg', createdAt: 1, updatedAt: 1 }];
    expect(() => parseArchive(zipWithManifest(manifest({ items }), { '../evil.jpg': new Uint8Array([1]) }))).toThrow(
      ArchiveError,
    );
  });

  test('rejects duplicate item ids and invalid ids', () => {
    const item = { id: 'a', title: 'A', description: null, image: null, createdAt: 1, updatedAt: 1 };
    expect(() => parseArchive(zipWithManifest(manifest({ items: [item, item] })))).toThrow(/appears twice/);
    expect(() => parseArchive(zipWithManifest(manifest({ items: [{ ...item, id: 'a/b' }] })))).toThrow(/invalid id/);
  });

  test('rejects items without a title', () => {
    const items = [{ id: 'a', title: '  ', description: null, image: null, createdAt: 1, updatedAt: 1 }];
    expect(() => parseArchive(zipWithManifest(manifest({ items })))).toThrow(/title of item 1/);
  });

  test('trims text from hand-edited files', () => {
    const items = [{ id: 'a', title: ' A ', description: '  ', image: null, createdAt: 1, updatedAt: 1 }];
    const [item] = parseArchive(zipWithManifest(manifest({ items }))).items;
    expect(item.title).toBe('A');
    expect(item.description).toBeNull();
    expect(item.collectionId).toBe('col-1');
  });

  test('round-trips single and multi select fields with their lists', () => {
    const fields: CustomField[] = [
      { id: 'f-colour', name: 'Colour', type: 'singleSelect', options: ['Red', 'Blue'] },
      { id: 'f-sets', name: 'Sets', type: 'multiSelect', options: ['Base', 'Jungle', 'Fossil'] },
    ];
    const archive = makeArchive(makeCollection({ fields }), [
      makeItem('a', { values: { 'f-colour': 'Blue', 'f-sets': ['Fossil', 'Base'] } }),
      makeItem('b'),
    ]);

    const bytes = buildArchive(archive);
    const parsed = parseArchive(bytes);

    expect(parsed.collection.fields).toEqual(fields);
    expect(parsed.items).toEqual(archive.items);
    const json = JSON.parse(strFromU8(unzipSync(bytes)['collection.json']));
    expect(json.collection.fields[0].options).toEqual(['Red', 'Blue']);
    expect(json.items[0].tags).toBeUndefined();
  });

  test('checks select values against the list', () => {
    const colour = { id: 'f-colour', name: 'Colour', type: 'singleSelect', options: ['Red', ' red ', '', 'Blue'] };
    const sets = { id: 'f-sets', name: 'Sets', type: 'multiSelect', options: ['Base', 'Jungle'] };
    const item = { id: 'a', title: 'A', description: null, image: null, createdAt: 1, updatedAt: 1 };
    const withValues = (values: unknown, fields: unknown[] = [colour, sets]) =>
      zipWithManifest(manifest({ collection: { ...manifest().collection, fields }, items: [{ ...item, values }] }));

    const parsed = parseArchive(withValues({ 'f-colour': 'blue', 'f-sets': ['jungle', 'Gone', 'Jungle'] }));
    expect(parsed.collection.fields[0].options).toEqual(['Red', 'Blue']);
    expect(parsed.items[0].values).toEqual({ 'f-colour': 'Blue', 'f-sets': ['Jungle'] });

    expect(() => parseArchive(withValues({ 'f-colour': 'Green' }))).toThrow(/value of "Colour" in item 1/);
    expect(() => parseArchive(withValues({ 'f-sets': 'Base' }))).toThrow(/value of "Sets" in item 1/);
    expect(() => parseArchive(withValues({}, [{ ...sets, options: 'Base' }]))).toThrow(/list of field 1/);
  });

  test('builds safe file names', () => {
    expect(archiveFileName('Trading cards')).toBe('Trading cards.collection.zip');
    expect(archiveFileName('a/b:c*?')).toBe('abc.collection.zip');
    expect(archiveFileName('???')).toBe('Collection.collection.zip');
  });
});
