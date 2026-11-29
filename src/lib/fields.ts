import type { CustomField, FieldType, FieldValue, Item } from '../data/types';

/** Every field type, in the order the "Add field" picker offers them, with its display label. */
export const FIELD_TYPES: readonly { type: FieldType; label: string }[] = [
  { type: 'singleLineText', label: 'Single-line text' },
  { type: 'multiLineText', label: 'Multi-line text' },
  { type: 'number', label: 'Number' },
  { type: 'date', label: 'Date' },
  { type: 'boolean', label: 'Yes / no' },
  { type: 'image', label: 'Image' },
  { type: 'singleSelect', label: 'Single select' },
  { type: 'multiSelect', label: 'Multi select' },
];

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const NUMBER_PATTERN = /^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/;

/**
 * Checks whether a value is one of the known field types.
 * @param value Anything.
 * @returns True when it is a `FieldType`.
 */
export function isFieldType(value: unknown): value is FieldType {
  return FIELD_TYPES.some((option) => option.type === value);
}

/**
 * Gives the display label of a field type.
 * @param type The field type.
 * @returns A label such as "Multi-line text".
 */
export function fieldTypeLabel(type: FieldType): string {
  return FIELD_TYPES.find((option) => option.type === type)?.label ?? type;
}

/**
 * Checks whether a field type picks its values from a list of options.
 * @param type The field type.
 * @returns True for `singleSelect` and `multiSelect`.
 */
export function isSelectType(type: FieldType): boolean {
  return type === 'singleSelect' || type === 'multiSelect';
}

/**
 * Tidies one list entry: trims it and collapses runs of whitespace into single spaces.
 * @param text The typed entry.
 * @returns The tidied entry; empty when nothing but whitespace was typed.
 */
export function normalizeOption(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/**
 * Finds the list entry that matches some text, ignoring case and extra whitespace.
 * @param options The field's entries.
 * @param text The text to look up.
 * @returns The entry as spelled in the list, or null when none matches.
 */
export function findOption(options: readonly string[], text: string): string | null {
  const key = normalizeOption(text).toLowerCase();
  if (!key) {
    return null;
  }
  return options.find((option) => option.toLowerCase() === key) ?? null;
}

/**
 * Tidies a list of entries for a select field.
 * @param options Raw entries from any source.
 * @returns The entries normalized (see `normalizeOption`), without blanks, non-strings or repeats
 * (ignoring case), keeping the first spelling and order.
 */
export function cleanOptions(options: readonly unknown[]): string[] {
  const cleaned: string[] = [];
  for (const option of options) {
    if (typeof option !== 'string') {
      continue;
    }
    const normalized = normalizeOption(option);
    if (normalized && !findOption(cleaned, normalized)) {
      cleaned.push(normalized);
    }
  }
  return cleaned;
}

/**
 * Picks the entries to suggest while the user types into a select field.
 * @param options The field's entries.
 * @param text What the user has typed. Blank text suggests nothing.
 * @param exclude Entries already chosen, which are not suggested again.
 * @param limit The most suggestions to give.
 * @returns Entries containing the text (ignoring case): those starting with it first, then the
 * rest, each group in list order.
 */
export function suggestOptions(
  options: readonly string[],
  text: string,
  exclude: readonly string[],
  limit = 8,
): string[] {
  const needle = normalizeOption(text).toLowerCase();
  if (!needle) {
    return [];
  }
  const candidates = options.filter((option) => !exclude.includes(option) && option.toLowerCase().includes(needle));
  const starting = candidates.filter((option) => option.toLowerCase().startsWith(needle));
  const containing = candidates.filter((option) => !option.toLowerCase().startsWith(needle));
  return [...starting, ...containing].slice(0, limit);
}

/**
 * Checks that text is a real calendar date written as `YYYY-MM-DD`.
 * @param text The text to check. Surrounding whitespace is not allowed.
 * @returns True for dates such as `2024-02-29`; false for `2023-02-29`, `2024-2-1` or blank text.
 */
export function isValidDate(text: string): boolean {
  const match = DATE_PATTERN.exec(text);
  if (!match) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/**
 * Reads a number typed by the user. A comma works as the decimal mark, so "3,5" is 3.5.
 * @param text The typed text; surrounding whitespace is ignored.
 * @returns The number, or null when the text is blank or not a plain decimal number (thousands
 * separators and exponents are not accepted).
 */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!NUMBER_PATTERN.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed.replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

/**
 * Checks a value against a field and tidies it.
 * @param field The field, whose type (and options, for select fields) the value must fit.
 * @param value Anything.
 * @returns The value to store, or null when it does not fit the field or is blank. Strings are
 * trimmed; select values take the list's spelling, and a multi select drops entries that are not
 * in the list and repeats.
 */
export function cleanValue(field: CustomField, value: unknown): FieldValue | null {
  switch (field.type) {
    case 'singleLineText':
    case 'multiLineText':
    case 'image': {
      if (typeof value !== 'string') {
        return null;
      }
      const trimmed = value.trim();
      return trimmed || null;
    }
    case 'date':
      return typeof value === 'string' && isValidDate(value.trim()) ? value.trim() : null;
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? value : null;
    case 'boolean':
      return typeof value === 'boolean' ? value : null;
    case 'singleSelect':
      return typeof value === 'string' ? findOption(field.options ?? [], value) : null;
    case 'multiSelect': {
      if (!Array.isArray(value)) {
        return null;
      }
      const picked: string[] = [];
      for (const entry of value) {
        const option = typeof entry === 'string' ? findOption(field.options ?? [], entry) : null;
        if (option && !picked.includes(option)) {
          picked.push(option);
        }
      }
      return picked.length > 0 ? picked : null;
    }
  }
}

/**
 * Keeps only the values that belong to one of the given fields and fit it.
 * @param values Values by field id, from any source.
 * @param fields The collection's fields.
 * @returns A new object holding the cleaned values (see `cleanValue`), in field order. Values for
 * unknown fields, values that do not fit and blank values are left out.
 */
export function cleanValues(values: Record<string, unknown>, fields: CustomField[]): Record<string, FieldValue> {
  const cleaned: Record<string, FieldValue> = {};
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(values, field.id)) {
      const value = cleanValue(field, values[field.id]);
      if (value !== null) {
        cleaned[field.id] = value;
      }
    }
  }
  return cleaned;
}

/**
 * Adds the select values that are missing from their field's list to that list.
 * @param fields The collection's fields.
 * @param values An item's values, by field id. Select values may hold entries the list does not
 * have yet.
 * @returns The same `fields` array when every select value is already in its list; otherwise a new
 * array in which those fields have the missing entries appended.
 */
export function withValueOptions(fields: CustomField[], values: Record<string, unknown>): CustomField[] {
  let changed = false;
  const updated = fields.map((field) => {
    const value = values[field.id];
    if (!isSelectType(field.type) || value === undefined) {
      return field;
    }
    const current = field.options ?? [];
    const options = cleanOptions([...current, ...(Array.isArray(value) ? value : [value])]);
    if (options.length === current.length) {
      return field;
    }
    changed = true;
    return { ...field, options };
  });
  return changed ? updated : fields;
}

/**
 * Checks whether two field values are the same.
 * @param a First value, or undefined for none.
 * @param b Second value, or undefined for none.
 * @returns True when both are missing, equal, or lists holding the same entries in the same order.
 */
export function sameValue(a: FieldValue | undefined, b: FieldValue | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((entry, index) => entry === b[index]);
  }
  return a === b;
}

/**
 * Checks whether two sets of field values are the same.
 * @param a First values, by field id.
 * @param b Second values, by field id.
 * @returns True when both hold the same field ids with identical values (see `sameValue`).
 */
export function sameValues(a: Record<string, FieldValue>, b: Record<string, FieldValue>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => sameValue(a[key], b[key]));
}

/**
 * Checks whether two field lists are the same.
 * @param a First list.
 * @param b Second list.
 * @returns True when both hold the same fields (id, name, type and list entries) in the same
 * order.
 */
export function sameFields(a: CustomField[], b: CustomField[]): boolean {
  return (
    a.length === b.length &&
    a.every((field, index) => {
      const other = b[index];
      return (
        field.id === other.id &&
        field.name === other.name &&
        field.type === other.type &&
        sameValue(field.options ?? [], other.options ?? [])
      );
    })
  );
}

/**
 * Lists the ids of every photo an item refers to: its own photo and its image field values.
 * @param item The item.
 * @param fields Its collection's fields.
 * @returns The image ids, without duplicates.
 */
export function itemImageIds(item: Item, fields: CustomField[]): string[] {
  const ids = new Set<string>();
  if (item.imageId) {
    ids.add(item.imageId);
  }
  for (const field of fields) {
    const value = item.values[field.id];
    if (field.type === 'image' && typeof value === 'string') {
      ids.add(value);
    }
  }
  return [...ids];
}

/**
 * Formats a `YYYY-MM-DD` date for display in the user's locale.
 * @param date A valid date string.
 * @returns A medium-length local date such as "3 May 2026".
 */
function formatDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  });
}

/**
 * Turns a field value into display text.
 * @param field The field the value belongs to.
 * @param value The stored value, or undefined when the item has none.
 * @returns The text to show; "Yes"/"No" for yes/no fields (a missing value counts as no), the
 * entries joined by ", " for multi selects, and an empty string for image fields and missing values
 * of other types.
 */
export function fieldValueText(field: CustomField, value: FieldValue | undefined): string {
  if (field.type === 'boolean') {
    return value === true ? 'Yes' : 'No';
  }
  if (value === undefined || field.type === 'image') {
    return '';
  }
  if (Array.isArray(value)) {
    return value.join(', ');
  }
  if (field.type === 'date' && typeof value === 'string') {
    return formatDate(value);
  }
  return String(value);
}

/** Search scope key for an item's title. Custom fields use their own id as key. */
export const TITLE_KEY = '@title';
/** Search scope key for an item's description. */
export const DESCRIPTION_KEY = '@description';

/**
 * Lists what a search can be limited to: the title, the description and every custom field except
 * image fields.
 * @param fields The collection's fields.
 * @returns Each choice's scope key (`TITLE_KEY`, `DESCRIPTION_KEY` or a field id) and display name,
 * in display order.
 */
export function searchChoices(fields: CustomField[]): { key: string; name: string }[] {
  return [
    { key: TITLE_KEY, name: 'Title' },
    { key: DESCRIPTION_KEY, name: 'Description' },
    ...fields.filter((field) => field.type !== 'image').map((field) => ({ key: field.id, name: field.name })),
  ];
}

/**
 * Builds the text that a search matches against.
 * @param item The item.
 * @param fields Its collection's fields.
 * @param scope Scope keys (see `searchChoices`) to search in. Empty searches the title, the
 * description and every field except image and yes/no fields. Otherwise only the chosen ones are
 * searched, and a chosen yes/no field matches "Yes" or "No".
 * @returns The searchable text, lowercased, with one line or more per searched part.
 */
export function searchableText(item: Item, fields: CustomField[], scope: readonly string[] = []): string {
  const everything = scope.length === 0;
  const parts: string[] = [];
  if (everything || scope.includes(TITLE_KEY)) {
    parts.push(item.title);
  }
  if (everything || scope.includes(DESCRIPTION_KEY)) {
    parts.push(item.description ?? '');
  }
  for (const field of fields) {
    if (field.type === 'image' || (everything ? field.type === 'boolean' : !scope.includes(field.id))) {
      continue;
    }
    const value = item.values[field.id];
    if (field.type === 'boolean') {
      parts.push(fieldValueText(field, value));
    } else if (value !== undefined) {
      parts.push(Array.isArray(value) ? value.join('\n') : String(value));
    }
  }
  return parts.join('\n').toLowerCase();
}

/**
 * Filters items by a free-text search.
 * @param items All items in the collection.
 * @param query Text matched case-insensitively (see `searchableText`). Blank matches all.
 * @param fields The collection's custom fields.
 * @param scope Scope keys to search in; empty searches everything searchable.
 * @returns The matching items, in their original order.
 */
export function filterItems(
  items: Item[],
  query: string,
  fields: CustomField[],
  scope: readonly string[] = [],
): Item[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return items;
  }
  return items.filter((item) => searchableText(item, fields, scope).includes(needle));
}

/**
 * Gives the short line shown under an item's title in lists.
 * @param item The item.
 * @param fields Its collection's fields.
 * @returns The description when there is one, otherwise the first few filled-in field values
 * (images and yes/no fields left out) joined by " · ", or null when there is nothing to show.
 */
export function itemSummary(item: Item, fields: CustomField[]): string | null {
  if (item.description) {
    return item.description;
  }
  const parts = fields
    .filter((field) => field.type !== 'image' && field.type !== 'boolean' && item.values[field.id] !== undefined)
    .slice(0, 3)
    .map((field) => fieldValueText(field, item.values[field.id]).replace(/\s+/g, ' '));
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * What a form holds for a non-image field while it is edited: typed text, a yes/no switch, or the
 * entries picked for a select field (at most one for a single select).
 */
export type FieldDraft = string | boolean | string[];

/**
 * Turns a stored value into what the form edits.
 * @param field The field (not an image field).
 * @param value The stored value, or undefined when there is none.
 * @returns A boolean for yes/no fields (missing counts as no), the picked entries for select
 * fields, otherwise the text to show in the input (empty when there is no value).
 */
export function valueToDraft(field: CustomField, value: FieldValue | undefined): FieldDraft {
  if (field.type === 'boolean') {
    return value === true;
  }
  if (isSelectType(field.type)) {
    if (value === undefined) {
      return [];
    }
    return Array.isArray(value) ? [...value] : [String(value)];
  }
  return value === undefined ? '' : String(value);
}

/**
 * Checks what the user typed into a field.
 * @param field The field (not an image field).
 * @param draft The form's current draft.
 * @returns A message saying what to fix, or null when the draft can be saved (blank drafts can).
 */
export function draftProblem(field: CustomField, draft: FieldDraft): string | null {
  if (typeof draft !== 'string' || !draft.trim()) {
    return null;
  }
  if (field.type === 'number' && parseNumber(draft) === null) {
    return 'Enter a number, such as 12 or 3.5.';
  }
  if (field.type === 'date' && !isValidDate(draft.trim())) {
    return 'Enter a date as YYYY-MM-DD, such as 2024-05-31.';
  }
  return null;
}

/**
 * Turns a form draft into the value to save.
 * @param field The field (not an image field), with every entry the draft may pick in its options.
 * @param draft The form's draft; it should have passed `draftProblem`.
 * @returns The value, or null for no value: blank or invalid text, a yes/no switch that is off, or
 * a select field with nothing picked.
 */
export function draftToValue(field: CustomField, draft: FieldDraft): FieldValue | null {
  if (field.type === 'boolean') {
    return draft === true ? true : null;
  }
  if (isSelectType(field.type)) {
    if (!Array.isArray(draft)) {
      return null;
    }
    return cleanValue(field, field.type === 'singleSelect' ? draft[0] : draft);
  }
  if (typeof draft !== 'string') {
    return null;
  }
  if (field.type === 'number') {
    return parseNumber(draft);
  }
  return cleanValue(field, draft);
}

/**
 * Checks a list of fields for missing or repeated names.
 * @param fields The fields as edited in the collection form.
 * @returns A message describing the first problem, or null when every field has a unique,
 * non-blank name (compared ignoring case and surrounding spaces).
 */
export function fieldsProblem(fields: CustomField[]): string | null {
  const seen = new Set<string>();
  for (const field of fields) {
    const name = field.name.trim();
    if (!name) {
      return 'Every field needs a name.';
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      return `There is more than one field called "${name}".`;
    }
    seen.add(key);
  }
  return null;
}
