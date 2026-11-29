import type { CustomField, FieldType, FieldValue, Item } from '../data/types';
import { ArchiveError, type CollectionArchive } from './archive';
import { decodeText, detectDelimiter, parseCsv } from './csv';
import { cleanOptions, FIELD_TYPES, findOption, isSelectType, isValidDate, normalizeOption, parseNumber } from './fields';
import { newId } from './ids';

/** A CSV file read into a header and data rows, with the ids its records will get. */
export interface CsvSource {
  /** Column names from the header row; blank names become "Column N" and repeats get " (2)". */
  columns: string[];
  /** Data rows with tidied cells, each exactly `columns.length` long. Fully blank rows are left out. */
  rows: string[][];
  /** Id for the new collection. */
  collectionId: string;
  /** Id for each column's field, by column index. */
  fieldIds: string[];
  /** Id for each row's item, by row index. */
  itemIds: string[];
}

/** What the user can still choose before a CSV file is imported. */
export interface CsvImportOptions {
  /** The new collection's name; must be non-blank (it is trimmed). */
  name: string;
  /** Index of the column whose cells become the item titles; every other column becomes a field. */
  titleColumn: number;
  /**
   * The field type of each column, by column index; one of `CSV_FIELD_TYPES`. The title column's
   * entry is ignored while it is the title column.
   */
  fieldTypes: FieldType[];
}

/** What importing one column as a field will give, for showing before the import. */
export interface CsvFieldReport {
  /** The column's index in `CsvSource.columns`. */
  column: number;
  /** How many rows will get a value for the field. */
  filled: number;
  /** How many non-blank cells do not fit the field's type and will be left empty. */
  unreadable: number;
  /** For select fields, how many entries the field's list will have; null for other types. */
  entries: number | null;
}

/** The field types a CSV column can become, in picker order: every type except images. */
export const CSV_FIELD_TYPES = FIELD_TYPES.filter((option) => option.type !== 'image');

const DAY_FIRST_DATE = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/;
const YES = new Set(['yes', 'y', 'true', '1', 'x', 'ja', 'j']);
const NO = new Set(['no', 'n', 'false', '0', 'nej']);

/**
 * Tidies a cell: unifies line breaks, trims every line's end and the whole text.
 * @param cell The raw cell text.
 * @returns The cleaned text; empty when the cell is blank.
 */
function cleanCell(cell: string): string {
  return cell
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

/**
 * Makes column names usable as field names: fills in blank ones and makes repeats unique
 * (ignoring case).
 * @param header The header row's cells.
 * @returns One non-blank, unique name per column.
 */
function columnNames(header: string[]): string[] {
  const used = new Set<string>();
  return header.map((cell, index) => {
    const base = cleanCell(cell).replace(/\s+/g, ' ') || `Column ${index + 1}`;
    let name = base;
    for (let copy = 2; used.has(name.toLowerCase()); copy += 1) {
      name = `${base} (${copy})`;
    }
    used.add(name.toLowerCase());
    return name;
  });
}

/**
 * Reads a CSV export, such as the one from the old collection app: a header row naming the
 * columns, then one row per item. The delimiter (`;`, `,` or tab) and the text encoding are
 * detected.
 * @param bytes The file's contents.
 * @returns The columns and rows, plus fresh ids for the collection, every field and every item.
 * @throws ArchiveError when the file has no header or no data rows.
 */
export function readCsv(bytes: Uint8Array): CsvSource {
  const text = decodeText(bytes);
  const [header, ...dataRows] = parseCsv(text, detectDelimiter(text));
  if (!header || header.every((cell) => !cleanCell(cell))) {
    throw new ArchiveError('This CSV file is empty. The first row must name the columns.');
  }
  const columns = columnNames(header);
  const rows = dataRows
    .map((row) => columns.map((_, index) => cleanCell(row[index] ?? '')))
    .filter((row) => row.some((cell) => cell));
  if (rows.length === 0) {
    throw new ArchiveError('This CSV file has no rows to import.');
  }
  return {
    columns,
    rows,
    collectionId: newId(),
    fieldIds: columns.map(() => newId()),
    itemIds: rows.map(() => newId()),
  };
}

/**
 * Turns a file name into a collection name.
 * @param fileName The imported file's name, such as `Stamps.csv`.
 * @returns The name without its extension, or "Imported collection" when nothing is left.
 */
export function collectionNameFromFile(fileName: string): string {
  return fileName.replace(/\.[^.]*$/, '').trim() || 'Imported collection';
}

/**
 * The choices a CSV import starts with.
 * @param source The file, from `readCsv`.
 * @param fileName The file's name, which gives the collection name.
 * @returns The first column as titles, and every column as "Multi-line text" when any of its
 * cells has a line break, otherwise "Single-line text".
 */
export function defaultCsvOptions(source: CsvSource, fileName: string): CsvImportOptions {
  return {
    name: collectionNameFromFile(fileName),
    titleColumn: 0,
    fieldTypes: source.columns.map((_, index) =>
      source.rows.some((row) => row[index].includes('\n')) ? 'multiLineText' : 'singleLineText',
    ),
  };
}

/**
 * Reads a date cell: `YYYY-MM-DD`, or day first as `D-M-YYYY`, `D.M.YYYY` or `D/M/YYYY`.
 * @param cell The cell text.
 * @returns The date as `YYYY-MM-DD`, or null when the cell is not a real date in one of those forms.
 */
function readDate(cell: string): string | null {
  if (isValidDate(cell)) {
    return cell;
  }
  const match = DAY_FIRST_DATE.exec(cell);
  if (!match) {
    return null;
  }
  const date = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  return isValidDate(date) ? date : null;
}

/**
 * Splits a cell into the entries of a multi select: one entry per line, with a comma or semicolon
 * at the end of a line dropped.
 * @param cell The cell text.
 * @returns The tidied, non-blank entries.
 */
function splitEntries(cell: string): string[] {
  return cell
    .split('\n')
    .map((line) => normalizeOption(line.replace(/[,;]\s*$/, '')))
    .filter(Boolean);
}

/**
 * Converts one column's cells into field values of a type.
 * @param cells The column's cells, one per row.
 * @param type The field type to convert to (not `image`).
 * @returns The value for each row (null for none), the list entries for select types (sorted
 * alphabetically, first spelling of each kept), and how many non-blank cells did not fit the type.
 * Numbers may use a decimal comma; yes/no cells accept yes/no, true/false, 1/0, x, ja/nej (only
 * "yes" is stored, as in the item form).
 */
function convertColumn(
  cells: string[],
  type: FieldType,
): { values: (FieldValue | null)[]; options?: string[]; unreadable: number } {
  let unreadable = 0;
  /**
   * Counts a cell that does not fit the type.
   * @returns Null, the value for such a cell.
   */
  const fail = () => {
    unreadable += 1;
    return null;
  };

  if (isSelectType(type)) {
    const entriesByRow = cells.map((cell) =>
      type === 'multiSelect' ? splitEntries(cell) : [normalizeOption(cell)].filter(Boolean),
    );
    const options = cleanOptions(entriesByRow.flat()).sort((a, b) => a.localeCompare(b));
    const values = entriesByRow.map((entries) => {
      const picked = cleanOptions(entries).map((entry) => findOption(options, entry)!);
      if (picked.length === 0) {
        return null;
      }
      return type === 'multiSelect' ? picked : picked[0];
    });
    return { values, options, unreadable };
  }

  const values = cells.map((cell): FieldValue | null => {
    if (!cell) {
      return null;
    }
    switch (type) {
      case 'number':
        return parseNumber(cell) ?? fail();
      case 'date':
        return readDate(cell) ?? fail();
      case 'boolean': {
        const word = cell.toLowerCase();
        if (YES.has(word)) {
          return true;
        }
        return NO.has(word) ? null : fail();
      }
      default:
        return cell;
    }
  });
  return { values, unreadable };
}

/**
 * Lists the columns that become fields with the import's current choices.
 * @param source The file.
 * @param options The import's choices.
 * @returns The column indexes, in file order, without the title column.
 */
function fieldColumns(source: CsvSource, options: CsvImportOptions): number[] {
  return source.columns.map((_, index) => index).filter((index) => index !== options.titleColumn);
}

/**
 * Works out what each field of a CSV import will get, for the review screen.
 * @param source The file, from `readCsv`.
 * @param options The import's choices.
 * @returns One report per field column, in file order.
 */
export function describeCsvFields(source: CsvSource, options: CsvImportOptions): CsvFieldReport[] {
  return fieldColumns(source, options).map((column) => {
    const converted = convertColumn(
      source.rows.map((row) => row[column]),
      options.fieldTypes[column],
    );
    return {
      column,
      filled: converted.values.filter((value) => value !== null).length,
      unreadable: converted.unreadable,
      entries: converted.options ? converted.options.length : null,
    };
  });
}

/**
 * Builds the collection a CSV file imports as. One column gives the item titles; every other column
 * becomes a custom field of the type chosen for it. Select fields list every entry found in their
 * column; a multi select takes one entry per line of a cell. There are no photos or descriptions.
 * @param source The file, from `readCsv`.
 * @param options The collection name, title column and field types.
 * @param now The import time (ms since epoch).
 * @returns A new collection with one item per row. Line breaks in titles become spaces, and a row
 * with a blank title cell takes its first non-blank cell as title. Cells that do not fit their
 * field's type are left empty. Items are timestamped one millisecond apart, first row oldest and
 * last row at `now`, so items with the same title are listed in the file's order.
 */
export function csvToArchive(source: CsvSource, options: CsvImportOptions, now: number): CollectionArchive {
  const fields: CustomField[] = [];
  const valuesByColumn = new Map<number, (FieldValue | null)[]>();
  for (const column of fieldColumns(source, options)) {
    const type = options.fieldTypes[column];
    const converted = convertColumn(
      source.rows.map((row) => row[column]),
      type,
    );
    const field: CustomField = { id: source.fieldIds[column], name: source.columns[column], type };
    fields.push(converted.options ? { ...field, options: converted.options } : field);
    valuesByColumn.set(column, converted.values);
  }

  const items = source.rows.map((row, rowIndex): Item => {
    const titleCell = row[options.titleColumn] || row.find((cell) => cell) || '';
    const values: Record<string, FieldValue> = {};
    for (const [column, columnValues] of valuesByColumn) {
      const value = columnValues[rowIndex];
      if (value !== null) {
        values[source.fieldIds[column]] = value;
      }
    }
    const time = now - (source.rows.length - 1 - rowIndex);
    return {
      id: source.itemIds[rowIndex],
      collectionId: source.collectionId,
      title: titleCell.replace(/\s*\n\s*/g, ' '),
      description: null,
      imageId: null,
      values,
      createdAt: time,
      updatedAt: time,
    };
  });

  return {
    exportedAt: now,
    collection: {
      id: source.collectionId,
      name: options.name.trim(),
      imageId: null,
      fields,
      createdAt: now,
      updatedAt: now,
    },
    items,
    images: new Map(),
  };
}
