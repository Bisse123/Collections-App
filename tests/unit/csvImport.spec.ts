import { expect, test } from '@playwright/test';

import { ArchiveError, buildArchive, parseArchive } from '../../src/lib/archive';
import { decodeText, detectDelimiter, parseCsv } from '../../src/lib/csv';
import type { FieldType } from '../../src/data/types';
import {
  collectionNameFromFile,
  csvToArchive,
  defaultCsvOptions,
  describeCsvFields,
  readCsv,
  type CsvImportOptions,
  type CsvSource,
} from '../../src/lib/csvImport';

/**
 * Encodes text the way the old collection app's export does: UTF-8 bytes read as Latin-1 and
 * written out as UTF-8 again, byte order mark included.
 * @param text The intended text.
 * @returns The double-encoded file bytes.
 */
function doubleEncoded(text: string): Uint8Array {
  const once = new TextEncoder().encode(`﻿${text}`);
  return new TextEncoder().encode(String.fromCharCode(...once));
}

const EXAMPLE = [
  '"Stempel nr";"Motiv";"Designer";"Bemærkinger"',
  '"COL1365";"Chocolate Doesn´t ask";"Marianne Design";"Passer sammen med Dies COL1365"',
  '"COL1343";"Cool Dude,\r\nHandy Man, \r\nMister Cool";"Marianne Design";""',
  '"";"";"";""',
  '"Gave fra Three Scoops";"Lille gris";"Three Scoops";""',
  '"";"Uden nummer";"Dixi Craft";"Sagde ""hej"""',
].join('\r\n');

/**
 * Builds import choices for a test, starting from the defaults.
 * @param source The file.
 * @param overrides Choices to change.
 * @returns The choices.
 */
function optionsFor(source: CsvSource, overrides: Partial<CsvImportOptions> = {}): CsvImportOptions {
  return { ...defaultCsvOptions(source, 'Stempler.csv'), ...overrides };
}

/**
 * Builds import choices that give some columns other field types.
 * @param source The file.
 * @param types The type for each column to change, by column index.
 * @returns The choices.
 */
function withTypes(source: CsvSource, types: Record<number, FieldType>): CsvImportOptions {
  const options = optionsFor(source);
  return { ...options, fieldTypes: options.fieldTypes.map((type, index) => types[index] ?? type) };
}

test.describe('CSV reading', () => {
  test('splits quoted cells with delimiters, line breaks and escaped quotes', () => {
    expect(parseCsv('a;"b;c";"d\r\ne"\r\n"say ""hi""";;x\n', ';')).toEqual([
      ['a', 'b;c', 'd\r\ne'],
      ['say "hi"', '', 'x'],
    ]);
  });

  test('detects the delimiter from the header row', () => {
    expect(detectDelimiter('"a;b";"c";"d"\n1,2,3,4,5')).toBe(';');
    expect(detectDelimiter('a,b,c')).toBe(',');
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(detectDelimiter('single')).toBe(',');
  });

  test('repairs double-encoded UTF-8 and drops the byte order mark', () => {
    expect(decodeText(doubleEncoded('Bemærkinger ø å ´ …'))).toBe('Bemærkinger ø å ´ …');
  });

  test('reads plain UTF-8, and Windows-1252 when the bytes are not UTF-8', () => {
    expect(decodeText(new TextEncoder().encode('﻿Blåbær'))).toBe('Blåbær');
    expect(decodeText(new Uint8Array([0x42, 0x6c, 0xe5, 0x62, 0xe6, 0x72]))).toBe('Blåbær');
  });

  test('reads the old app export: header, tidied cells, blank rows dropped', () => {
    const source = readCsv(doubleEncoded(EXAMPLE));

    expect(source.columns).toEqual(['Stempel nr', 'Motiv', 'Designer', 'Bemærkinger']);
    expect(source.rows).toEqual([
      ['COL1365', 'Chocolate Doesn´t ask', 'Marianne Design', 'Passer sammen med Dies COL1365'],
      ['COL1343', 'Cool Dude,\nHandy Man,\nMister Cool', 'Marianne Design', ''],
      ['Gave fra Three Scoops', 'Lille gris', 'Three Scoops', ''],
      ['', 'Uden nummer', 'Dixi Craft', 'Sagde "hej"'],
    ]);
    expect(new Set([source.collectionId, ...source.fieldIds, ...source.itemIds]).size).toBe(1 + 4 + 4);
  });

  test('names blank and repeated columns', () => {
    const source = readCsv(new TextEncoder().encode('Name,,name,Name\n1,2,3,4'));
    expect(source.columns).toEqual(['Name', 'Column 2', 'name (2)', 'Name (3)']);
  });

  test('rejects files without a header or without rows', () => {
    expect(() => readCsv(new Uint8Array())).toThrow(ArchiveError);
    expect(() => readCsv(new TextEncoder().encode('a;b\n;\n'))).toThrow(/no rows/);
  });
});

test.describe('CSV to collection', () => {
  test('turns the title column into titles and every other column into a field', () => {
    const source = readCsv(doubleEncoded(EXAMPLE));
    const archive = csvToArchive(source, optionsFor(source, { name: '  Stempler ' }), 10_000);

    expect(archive.collection).toMatchObject({ id: source.collectionId, name: 'Stempler', imageId: null });
    expect(archive.collection.fields).toEqual([
      { id: source.fieldIds[1], name: 'Motiv', type: 'multiLineText' },
      { id: source.fieldIds[2], name: 'Designer', type: 'singleLineText' },
      { id: source.fieldIds[3], name: 'Bemærkinger', type: 'singleLineText' },
    ]);
    expect(archive.items.map((item) => item.id)).toEqual(source.itemIds);
    expect(archive.items.map((item) => item.title)).toEqual([
      'COL1365',
      'COL1343',
      'Gave fra Three Scoops',
      'Uden nummer',
    ]);
    expect(archive.items[1].values).toEqual({
      [source.fieldIds[1]]: 'Cool Dude,\nHandy Man,\nMister Cool',
      [source.fieldIds[2]]: 'Marianne Design',
    });
    expect(archive.items.map((item) => item.updatedAt)).toEqual([9_997, 9_998, 9_999, 10_000]);
    expect(archive.items.every((item) => item.collectionId === source.collectionId)).toBe(true);
  });

  test('flattens line breaks when a multi-line column holds the titles', () => {
    const source = readCsv(doubleEncoded(EXAMPLE));
    const archive = csvToArchive(source, optionsFor(source, { titleColumn: 1 }), 1);

    expect(archive.items[1].title).toBe('Cool Dude, Handy Man, Mister Cool');
    expect(archive.collection.fields.map((field) => field.name)).toEqual(['Stempel nr', 'Designer', 'Bemærkinger']);
    expect(archive.items[0].values[source.fieldIds[0]]).toBe('COL1365');
  });

  test('builds a collection that survives an export round trip', () => {
    const source = readCsv(doubleEncoded(EXAMPLE));
    for (const options of [optionsFor(source), withTypes(source, { 1: 'multiSelect', 2: 'singleSelect' })]) {
      const archive = csvToArchive(source, options, 5);
      const parsed = parseArchive(buildArchive(archive));
      expect(parsed.collection).toEqual(archive.collection);
      expect(parsed.items).toEqual(archive.items);
    }
  });

  test('makes select fields with a list of every value in the column', () => {
    const source = readCsv(doubleEncoded(EXAMPLE));
    const options = withTypes(source, { 1: 'multiSelect', 2: 'singleSelect' });
    const archive = csvToArchive(source, options, 1);

    expect(archive.collection.fields).toEqual([
      {
        id: source.fieldIds[1],
        name: 'Motiv',
        type: 'multiSelect',
        options: ['Chocolate Doesn´t ask', 'Cool Dude', 'Handy Man', 'Lille gris', 'Mister Cool', 'Uden nummer'],
      },
      {
        id: source.fieldIds[2],
        name: 'Designer',
        type: 'singleSelect',
        options: ['Dixi Craft', 'Marianne Design', 'Three Scoops'],
      },
      { id: source.fieldIds[3], name: 'Bemærkinger', type: 'singleLineText' },
    ]);
    expect(archive.items[1].values).toEqual({
      [source.fieldIds[1]]: ['Cool Dude', 'Handy Man', 'Mister Cool'],
      [source.fieldIds[2]]: 'Marianne Design',
    });
    expect(describeCsvFields(source, options)).toEqual([
      { column: 1, filled: 4, unreadable: 0, entries: 6 },
      { column: 2, filled: 4, unreadable: 0, entries: 3 },
      { column: 3, filled: 2, unreadable: 0, entries: null },
    ]);
  });

  test('reads numbers, dates and yes/no cells and leaves the rest empty', () => {
    const source = readCsv(
      new TextEncoder().encode('Name;Price;Bought;Signed\nA;3,5;31-05-2024;Ja\nB;abc;2024-02-30;nej\nC;;2024-01-02;maybe\n'),
    );
    const options = withTypes(source, { 1: 'number', 2: 'date', 3: 'boolean' });
    const archive = csvToArchive(source, options, 1);
    const [price, bought, signed] = source.fieldIds.slice(1);

    expect(archive.items.map((item) => item.values)).toEqual([
      { [price]: 3.5, [bought]: '2024-05-31', [signed]: true },
      {},
      { [bought]: '2024-01-02' },
    ]);
    expect(describeCsvFields(source, options)).toEqual([
      { column: 1, filled: 1, unreadable: 1, entries: null },
      { column: 2, filled: 2, unreadable: 1, entries: null },
      { column: 3, filled: 1, unreadable: 1, entries: null },
    ]);
  });

  test('names the collection after the file', () => {
    expect(collectionNameFromFile('Export.csv')).toBe('Export');
    expect(collectionNameFromFile('My stamps.v2.CSV')).toBe('My stamps.v2');
    expect(collectionNameFromFile('.csv')).toBe('Imported collection');
  });
});
