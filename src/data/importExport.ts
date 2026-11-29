import { archiveFileName, buildArchive, parseArchive, type CollectionArchive } from '../lib/archive';
import { csvToArchive, defaultCsvOptions, readCsv, type CsvImportOptions, type CsvSource } from '../lib/csvImport';
import { itemImageIds } from '../lib/fields';
import { planImport, reviewImport, type ImportChoices, type ImportReview } from '../lib/importDiff';
import type { PickedFile } from '../platform/files';
import { store } from './store';
import type { StoredImage } from './types';

/** An import file that has been read and compared with this device, waiting for the user. */
export interface PreparedImport {
  archive: CollectionArchive;
  review: ImportReview;
  /**
   * For a CSV file, the file and the choices the review screen can still change; null for a
   * collection export.
   */
  csv: { source: CsvSource; options: CsvImportOptions } | null;
}

let pendingImport: PreparedImport | null = null;

/**
 * Packs a collection into an export file.
 * @param collectionId The collection to export.
 * @returns The file name to offer and the ZIP file's bytes.
 * @throws Error when the collection does not exist; ArchiveError when a photo is missing.
 */
export async function exportCollection(
  collectionId: string,
): Promise<{ fileName: string; bytes: Uint8Array }> {
  const collection = await store.getCollection(collectionId);
  if (!collection) {
    throw new Error('This collection no longer exists.');
  }
  const items = await store.listItems(collectionId);
  items.sort((a, b) => a.createdAt - b.createdAt);

  const images = new Map<string, StoredImage>();
  const imageIds = [
    ...(collection.imageId ? [collection.imageId] : []),
    ...items.flatMap((item) => itemImageIds(item, collection.fields)),
  ];
  for (const id of imageIds) {
    const image = await store.getImage(id);
    if (image) {
      images.set(id, image);
    }
  }

  const bytes = buildArchive({ exportedAt: Date.now(), collection, items, images });
  return { fileName: archiveFileName(collection.name), bytes };
}

/**
 * Reads an import file and compares it with this device. A file whose name ends in `.csv` is read
 * as a CSV export from another app and always becomes a new collection, with new ids; anything else
 * must be a collection export made by this app.
 * @param file The chosen file.
 * @returns The parsed file and its review. A CSV file starts with the choices of
 * `defaultCsvOptions`. Nothing is saved yet.
 * @throws ArchiveError when the file is not a valid collection export or CSV file.
 */
export async function prepareImport(file: PickedFile): Promise<PreparedImport> {
  if (/.csv$/i.test(file.name)) {
    const source = readCsv(file.bytes);
    return withCsvOptions(source, defaultCsvOptions(source, file.name));
  }
  const archive = parseArchive(file.bytes);
  const collection = await store.getCollection(archive.collection.id);
  const local = collection ? { collection, items: await store.listItems(collection.id) } : null;
  return { archive, review: reviewImport(local, archive), csv: null };
}

/**
 * Builds the import for a CSV file with the given choices.
 * @param source The CSV file.
 * @param options The collection name, title column and field types.
 * @returns The import of a new collection.
 */
function withCsvOptions(source: CsvSource, options: CsvImportOptions): PreparedImport {
  const archive = csvToArchive(source, options, Date.now());
  return { archive, review: reviewImport(null, archive), csv: { source, options } };
}

/**
 * Changes the choices of a CSV import.
 * @param prepared A CSV import from `prepareImport`.
 * @param options The new collection name, title column and field types.
 * @returns The rebuilt import; the collection, its fields and its items keep their ids.
 * @throws Error when `prepared` is not a CSV import.
 */
export function updateCsvImport(prepared: PreparedImport, options: CsvImportOptions): PreparedImport {
  if (!prepared.csv) {
    throw new Error('Only CSV imports have options.');
  }
  return withCsvOptions(prepared.csv.source, options);
}

/**
 * Saves an import in one transaction, as decided on the review screen.
 * @param prepared The import from `prepareImport`.
 * @param choices What the user decided.
 * @returns The imported collection's id.
 */
export async function applyImport(prepared: PreparedImport, choices: ImportChoices): Promise<string> {
  await store.commit(planImport(prepared.review, prepared.archive, choices));
  return prepared.archive.collection.id;
}

/**
 * Hands a prepared import to the review screen.
 * @param prepared The import to review, or null to clear it.
 * @returns Nothing. Replaces any import already waiting.
 */
export function setPendingImport(prepared: PreparedImport | null): void {
  pendingImport = prepared;
}

/**
 * Gives the import waiting for review.
 * @returns The waiting import, or null when there is none (for example after a page reload).
 */
export function getPendingImport(): PreparedImport | null {
  return pendingImport;
}
