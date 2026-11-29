import { expect, test } from '@playwright/test';

import type { CustomField } from '../../src/data/types';
import {
  DESCRIPTION_KEY,
  TITLE_KEY,
  cleanOptions,
  cleanValues,
  draftProblem,
  draftToValue,
  fieldsProblem,
  fieldValueText,
  filterItems,
  findOption,
  isValidDate,
  itemImageIds,
  itemSummary,
  parseNumber,
  searchableText,
  searchChoices,
  suggestOptions,
  valueToDraft,
  withValueOptions,
} from '../../src/lib/fields';
import { makeItem } from '../support/fixtures';

const FIELDS: CustomField[] = [
  { id: 'f-text', name: 'Maker', type: 'singleLineText' },
  { id: 'f-long', name: 'Notes', type: 'multiLineText' },
  { id: 'f-num', name: 'Year', type: 'number' },
  { id: 'f-date', name: 'Bought', type: 'date' },
  { id: 'f-bool', name: 'Signed', type: 'boolean' },
  { id: 'f-img', name: 'Back', type: 'image' },
  { id: 'f-one', name: 'Colour', type: 'singleSelect', options: ['Red', 'Blue'] },
  { id: 'f-many', name: 'Sets', type: 'multiSelect', options: ['Base', 'Jungle', 'Fossil'] },
];

/**
 * Finds a field of `FIELDS` by id.
 * @param id The field's id.
 * @returns The field.
 */
function field(id: string): CustomField {
  return FIELDS.find((candidate) => candidate.id === id)!;
}

test.describe('custom fields', () => {
  test('keeps only values that match a field and its type', () => {
    expect(
      cleanValues(
        {
          'f-text': '  Acme ',
          'f-long': '   ',
          'f-num': '12',
          'f-date': '2024-02-30',
          'f-bool': false,
          'f-img': 'img-1',
          unknown: 'x',
        },
        FIELDS,
      ),
    ).toEqual({ 'f-text': 'Acme', 'f-bool': false, 'f-img': 'img-1' });
    expect(cleanValues({ 'f-num': 3.5, 'f-date': '2024-02-29' }, FIELDS)).toEqual({ 'f-num': 3.5, 'f-date': '2024-02-29' });
  });

  test('reads numbers with a dot or a comma and rejects anything else', () => {
    expect(parseNumber(' 12 ')).toBe(12);
    expect(parseNumber('3,5')).toBe(3.5);
    expect(parseNumber('-.5')).toBe(-0.5);
    for (const text of ['', 'abc', '1,000.5', '1e3', '12 cm']) {
      expect(parseNumber(text)).toBeNull();
    }
  });

  test('accepts only real YYYY-MM-DD dates', () => {
    expect(isValidDate('2024-02-29')).toBe(true);
    expect(isValidDate('2023-02-29')).toBe(false);
    expect(isValidDate('2024-2-1')).toBe(false);
  });

  test('checks and converts form drafts', () => {
    expect(draftProblem(field('f-num'), 'twelve')).toMatch(/number/);
    expect(draftProblem(field('f-num'), '')).toBeNull();
    expect(draftProblem(field('f-date'), '31/05/2024')).toMatch(/YYYY-MM-DD/);
    expect(draftToValue(field('f-num'), '3,5')).toBe(3.5);
    expect(draftToValue(field('f-text'), '  ')).toBeNull();
    expect(draftToValue(field('f-bool'), true)).toBe(true);
    expect(draftToValue(field('f-bool'), false)).toBeNull();
  });

  test('rejects blank and repeated field names', () => {
    expect(fieldsProblem(FIELDS)).toBeNull();
    expect(fieldsProblem([...FIELDS, { id: 'x', name: ' ', type: 'singleLineText' }])).toMatch(/needs a name/);
    expect(fieldsProblem([...FIELDS, { id: 'x', name: ' maker ', type: 'number' }])).toMatch(/"maker"/);
  });

  test('lists every photo of an item, including image fields', () => {
    const item = makeItem('a', { imageId: 'img-own', values: { 'f-img': 'img-back', 'f-text': 'img-not' } });
    expect(itemImageIds(item, FIELDS)).toEqual(['img-own', 'img-back']);
  });

  test('searches and summarises field values', () => {
    const item = makeItem('a', { title: 'Stamp', values: { 'f-text': 'Acme', 'f-num': 1999, 'f-img': 'img-x' } });
    expect(searchableText(item, FIELDS)).toContain('acme');
    expect(searchableText(item, FIELDS)).toContain('1999');
    expect(searchableText(item, FIELDS)).not.toContain('img-x');
    expect(itemSummary(item, FIELDS)).toBe('Acme · 1999');
    expect(itemSummary({ ...item, description: 'Mint' }, FIELDS)).toBe('Mint');
  });

  test('searches only the chosen fields', () => {
    const item = makeItem('a', {
      title: 'Stamp',
      description: 'Acme print',
      values: { 'f-text': 'Acme', 'f-num': 1999, 'f-bool': true, 'f-img': 'img-acme' },
    });
    expect(searchChoices(FIELDS).map((choice) => choice.name)).toEqual([
      'Title',
      'Description',
      'Maker',
      'Notes',
      'Year',
      'Bought',
      'Signed',
      'Colour',
      'Sets',
    ]);
    expect(filterItems([item], 'acme', FIELDS, [TITLE_KEY])).toEqual([]);
    expect(filterItems([item], 'acme', FIELDS, ['f-text'])).toEqual([item]);
    expect(filterItems([item], 'acme', FIELDS, [DESCRIPTION_KEY])).toEqual([item]);
    expect(filterItems([item], 'acme', FIELDS, ['f-num', 'f-img'])).toEqual([]);
    expect(filterItems([item], 'yes', FIELDS)).toEqual([]);
    expect(filterItems([item], 'yes', FIELDS, ['f-bool'])).toEqual([item]);
    expect(filterItems([makeItem('b')], 'no', FIELDS, ['f-bool'])).toHaveLength(1);
  });

  test('select values must come from the list and take its spelling', () => {
    expect(
      cleanValues({ 'f-one': ' blue ', 'f-many': ['jungle', 'Gone', 'Base', 'JUNGLE'] }, FIELDS),
    ).toEqual({ 'f-one': 'Blue', 'f-many': ['Jungle', 'Base'] });
    expect(cleanValues({ 'f-one': 'Green', 'f-many': ['Gone'] }, FIELDS)).toEqual({});
    expect(cleanValues({ 'f-one': ['Red'], 'f-many': 'Base' }, FIELDS)).toEqual({});
  });

  test('tidies list entries and finds them ignoring case', () => {
    expect(cleanOptions([' Red ', 'red', '', 'Dark   blue', 7, 'Blue'])).toEqual(['Red', 'Dark blue', 'Blue']);
    expect(findOption(['Red', 'Dark blue'], ' dark  BLUE ')).toBe('Dark blue');
    expect(findOption(['Red'], '  ')).toBeNull();
  });

  test('suggests matching entries, starting matches first, without picked ones', () => {
    const options = ['Fossil', 'Base', 'Base II', 'Jungle', 'Team Rocket'];
    expect(suggestOptions(options, 'se', [])).toEqual(['Base', 'Base II']);
    expect(suggestOptions(options, 'ba', ['Base'])).toEqual(['Base II']);
    expect(suggestOptions(options, 'o', [])).toEqual(['Fossil', 'Team Rocket']);
    expect(suggestOptions(options, '  ', [])).toEqual([]);
    expect(suggestOptions(options, 'e', [], 2)).toHaveLength(2);
  });

  test('adds new select values to their lists', () => {
    expect(withValueOptions(FIELDS, { 'f-one': 'red', 'f-many': ['Base'] })).toBe(FIELDS);
    const updated = withValueOptions(FIELDS, { 'f-one': 'Green', 'f-many': ['Base', 'Team Rocket'] });
    expect(updated.find((candidate) => candidate.id === 'f-one')?.options).toEqual(['Red', 'Blue', 'Green']);
    expect(updated.find((candidate) => candidate.id === 'f-many')?.options).toEqual([
      'Base',
      'Jungle',
      'Fossil',
      'Team Rocket',
    ]);
    expect(FIELDS.find((candidate) => candidate.id === 'f-one')?.options).toEqual(['Red', 'Blue']);
  });

  test('edits, shows and searches select values', () => {
    expect(valueToDraft(field('f-one'), 'Red')).toEqual(['Red']);
    expect(valueToDraft(field('f-many'), undefined)).toEqual([]);
    expect(draftToValue(field('f-one'), ['Blue'])).toBe('Blue');
    expect(draftToValue(field('f-one'), [])).toBeNull();
    expect(draftToValue(field('f-many'), ['Fossil', 'Base'])).toEqual(['Fossil', 'Base']);
    expect(draftToValue(field('f-many'), [])).toBeNull();

    const item = makeItem('a', { title: 'Card', values: { 'f-one': 'Red', 'f-many': ['Base', 'Fossil'] } });
    expect(fieldValueText(field('f-many'), item.values['f-many'])).toBe('Base, Fossil');
    expect(itemSummary(item, FIELDS)).toBe('Red · Base, Fossil');
    expect(filterItems([item, makeItem('b')], 'fossil', FIELDS)).toEqual([item]);
  });
});
