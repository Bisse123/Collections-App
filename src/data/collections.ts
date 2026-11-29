import {
  cleanOptions,
  cleanValues,
  fieldsProblem,
  isSelectType,
  itemImageIds,
  sameValues,
  withValueOptions,
} from '../lib/fields';
import { newId } from '../lib/ids';
import { store } from './store';
import type {
  Collection,
  CollectionSummary,
  CustomField,
  FieldValue,
  Item,
  StoreChanges,
  StoredImage,
} from './types';

/** Compares item titles in the user's language, ignoring case, with numbers compared by value. */
const TITLE_ORDER = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** What a form wants done with a record's photo when saving. */
export type PhotoUpdate =
  | { kind: 'keep' }
  | { kind: 'remove' }
  | { kind: 'replace'; image: StoredImage };

/** The user-editable fields of an item. */
export interface ItemFields {
  title: string;
  description: string | null;
  /**
   * Values of the collection's custom fields other than image fields, by field id. A field left
   * out has no value. Select values may use entries the field's list does not have yet; saving
   * adds them to the list.
   */
  values: Record<string, FieldValue>;
  /**
   * What to do with the photo of each image field, by field id. An image field left out keeps its
   * current photo.
   */
  imageUpdates: Record<string, PhotoUpdate>;
}

/**
 * Works out the image id to save and the image writes and deletes for a photo update.
 * @param currentImageId The record's photo before the save, or null.
 * @param photo What to do with the photo.
 * @returns The record's new image id, plus the store changes for the image itself.
 */
function applyPhotoUpdate(
  currentImageId: string | null,
  photo: PhotoUpdate,
): { imageId: string | null; changes: StoreChanges } {
  if (photo.kind === 'keep') {
    return { imageId: currentImageId, changes: {} };
  }
  const deleteImageIds = currentImageId ? [currentImageId] : [];
  if (photo.kind === 'remove') {
    return { imageId: null, changes: { deleteImageIds } };
  }
  const imageId = newId();
  return { imageId, changes: { putImages: [{ id: imageId, image: photo.image }], deleteImageIds } };
}

/**
 * Combines the image writes and deletes of several store changes.
 * @param all The changes to combine. Only `putImages` and `deleteImageIds` are read.
 * @returns One set of changes holding every image write and delete.
 */
function mergeImageChanges(all: StoreChanges[]): { putImages: StoreChanges['putImages']; deleteImageIds: string[] } {
  return {
    putImages: all.flatMap((changes) => changes.putImages ?? []),
    deleteImageIds: all.flatMap((changes) => changes.deleteImageIds ?? []),
  };
}

/**
 * Tidies a list of custom fields for saving.
 * @param fields The fields from the collection form.
 * @returns New field records with trimmed names. Select fields get their entries tidied (see
 * `cleanOptions`); other fields have none.
 * @throws Error when a name is blank or used twice.
 */
function prepareFields(fields: CustomField[]): CustomField[] {
  const prepared = fields.map((field): CustomField => {
    const base = { id: field.id, name: field.name.trim(), type: field.type };
    return isSelectType(field.type) ? { ...base, options: cleanOptions(field.options ?? []) } : base;
  });
  const problem = fieldsProblem(prepared);
  if (problem) {
    throw new Error(problem);
  }
  return prepared;
}

/**
 * Works out an item's new custom field values, including the photos of its image fields.
 * @param fields The collection's fields.
 * @param currentValues The item's values before the save (empty for a new item).
 * @param values The new non-image values, by field id.
 * @param imageUpdates What to do with each image field's photo, by field id.
 * @returns The cleaned values to save, plus the image writes and deletes they need. Photos of the
 * current values that end up unused are deleted.
 */
function applyValueUpdates(
  fields: CustomField[],
  currentValues: Record<string, FieldValue>,
  values: Record<string, FieldValue>,
  imageUpdates: Record<string, PhotoUpdate>,
): { values: Record<string, FieldValue>; changes: ReturnType<typeof mergeImageChanges> } {
  const merged: Record<string, FieldValue> = { ...values };
  const imageChanges: StoreChanges[] = [];
  for (const field of fields) {
    if (field.type !== 'image') {
      continue;
    }
    const current = currentValues[field.id];
    const { imageId, changes } = applyPhotoUpdate(
      typeof current === 'string' ? current : null,
      imageUpdates[field.id] ?? { kind: 'keep' },
    );
    imageChanges.push(changes);
    if (imageId) {
      merged[field.id] = imageId;
    } else {
      delete merged[field.id];
    }
  }
  const cleaned = cleanValues(merged, fields);
  const changes = mergeImageChanges(imageChanges);
  const kept = new Set(Object.values(cleaned));
  for (const field of fields) {
    const value = currentValues[field.id];
    if (
      field.type === 'image' &&
      typeof value === 'string' &&
      !kept.has(value) &&
      !changes.deleteImageIds.includes(value)
    ) {
      changes.deleteImageIds.push(value);
    }
  }
  return { values: cleaned, changes };
}

/**
 * Works out whether saving an item also has to save its collection, because new entries were
 * added to select field lists.
 * @param collection The collection as stored.
 * @param fields Its fields after `withValueOptions`.
 * @param now The save's timestamp.
 * @returns The collection to write, with the new fields and `updatedAt`, or an empty list when
 * `fields` is unchanged.
 */
function listChanges(collection: Collection, fields: CustomField[], now: number): Collection[] {
  return fields === collection.fields ? [] : [{ ...collection, fields, updatedAt: now }];
}

/**
 * Lists every collection with its item count and card image.
 * @returns All collections sorted by name, ignoring case.
 */
export async function listCollectionSummaries(): Promise<CollectionSummary[]> {
  const collections = await store.listCollections();
  const summaries = await Promise.all(
    collections.map(async (collection) => {
      const items = await store.listItems(collection.id);
      const newestWithPhoto = items
        .filter((item) => item.imageId)
        .sort((a, b) => b.updatedAt - a.updatedAt)[0];
      return {
        ...collection,
        itemCount: items.length,
        coverImageId: collection.imageId ?? newestWithPhoto?.imageId ?? null,
      };
    }),
  );
  return summaries.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * Loads one collection's details.
 * @param id The collection's id.
 * @returns The collection, or null if it does not exist.
 */
export function getCollection(id: string): Promise<Collection | null> {
  return store.getCollection(id);
}

/**
 * Creates a new, empty collection.
 * @param name The display name; must be non-blank (it is trimmed).
 * @param photo The collection's photo: `replace` to give it one, anything else for none.
 * @param fields The collection's custom fields, in display order. Names must be non-blank and
 * unique ignoring case; they are trimmed.
 * @returns The new collection's id.
 * @throws Error when a field name is blank or used twice.
 */
export async function createCollection(name: string, photo: PhotoUpdate, fields: CustomField[]): Promise<string> {
  const now = Date.now();
  const preparedFields = prepareFields(fields);
  const { imageId, changes } = applyPhotoUpdate(null, photo);
  const collection: Collection = {
    id: newId(),
    name: name.trim(),
    imageId,
    fields: preparedFields,
    createdAt: now,
    updatedAt: now,
  };
  await store.commit({ ...changes, putCollections: [collection] });
  return collection.id;
}

/**
 * Saves a collection's name, photo and custom fields and bumps its `updatedAt`. Items lose their
 * values for fields that were removed or whose type changed, including those fields' photos, and
 * the select entries that were taken off a field's list; each item that loses a value has its
 * `updatedAt` bumped too.
 * @param id The collection's id.
 * @param name The new display name; must be non-blank (it is trimmed).
 * @param photo What to do with the collection's photo. A replaced or removed photo is deleted.
 * @param fields The collection's new custom fields, in display order. Names must be non-blank and
 * unique ignoring case; they are trimmed.
 * @returns Resolves once saved.
 * @throws Error when the collection no longer exists, or a field name is blank or used twice.
 */
export async function updateCollection(
  id: string,
  name: string,
  photo: PhotoUpdate,
  fields: CustomField[],
): Promise<void> {
  const [current, items] = await Promise.all([store.getCollection(id), store.listItems(id)]);
  if (!current) {
    throw new Error('This collection no longer exists.');
  }
  const preparedFields = prepareFields(fields);
  const now = Date.now();
  const { imageId, changes } = applyPhotoUpdate(current.imageId, photo);

  const putItems: Item[] = [];
  const deleteImageIds = [...(changes.deleteImageIds ?? [])];
  for (const item of items) {
    const values = cleanValues(item.values, preparedFields);
    if (sameValues(values, item.values)) {
      continue;
    }
    const updated = { ...item, values, updatedAt: now };
    const remaining = new Set(itemImageIds(updated, preparedFields));
    deleteImageIds.push(...itemImageIds(item, current.fields).filter((id) => !remaining.has(id)));
    putItems.push(updated);
  }

  await store.commit({
    putImages: changes.putImages,
    deleteImageIds,
    putItems,
    putCollections: [{ ...current, name: name.trim(), imageId, fields: preparedFields, updatedAt: now }],
  });
}

/**
 * Deletes a collection with its photo and all of its items and their photos.
 * @param id The collection's id.
 * @returns Resolves once everything is deleted.
 */
export async function deleteCollection(id: string): Promise<void> {
  const [collection, items] = await Promise.all([store.getCollection(id), store.listItems(id)]);
  const fields = collection?.fields ?? [];
  const imageIds = [
    ...(collection?.imageId ? [collection.imageId] : []),
    ...items.flatMap((item) => itemImageIds(item, fields)),
  ];
  await store.commit({
    deleteCollectionIds: [id],
    deleteItemIds: items.map((item) => item.id),
    deleteImageIds: imageIds,
  });
}

/**
 * Lists every item in a collection.
 * @param collectionId The collection's id.
 * @returns The items sorted alphabetically by title, ignoring case and comparing
 * numbers by value ("Card 2" before "Card 10"). Items with the same title are listed oldest first.
 */
export async function listItems(collectionId: string): Promise<Item[]> {
  const items = await store.listItems(collectionId);
  return items.sort(
    (a, b) =>
      TITLE_ORDER.compare(a.title, b.title) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
  );
}

/**
 * Loads one item.
 * @param id The item's id.
 * @returns The item, or null if it does not exist.
 */
export function getItem(id: string): Promise<Item | null> {
  return store.getItem(id);
}

/**
 * Creates an item in a collection.
 * @param collectionId The collection to add the item to.
 * @param fields The item's fields. `title` must be non-blank; text is trimmed and values that do
 * not fit the collection's fields dropped. Select entries missing from their field's list are
 * added to it, which saves the collection and bumps its `updatedAt`.
 * @param photo The item's photo: `replace` to give it one, anything else for none.
 * @returns The new item's id.
 * @throws Error when the collection no longer exists.
 */
export async function createItem(
  collectionId: string,
  fields: ItemFields,
  photo: PhotoUpdate,
): Promise<string> {
  const collection = await store.getCollection(collectionId);
  if (!collection) {
    throw new Error('This collection no longer exists.');
  }
  const now = Date.now();
  const { imageId, changes } = applyPhotoUpdate(null, photo);
  const collectionFields = withValueOptions(collection.fields, fields.values);
  const valueUpdate = applyValueUpdates(collectionFields, {}, fields.values, fields.imageUpdates);
  const item: Item = {
    id: newId(),
    collectionId,
    title: fields.title.trim(),
    description: fields.description?.trim() || null,
    imageId,
    values: valueUpdate.values,
    createdAt: now,
    updatedAt: now,
  };
  await store.commit({
    ...mergeImageChanges([changes, valueUpdate.changes]),
    putItems: [item],
    putCollections: listChanges(collection, collectionFields, now),
  });
  return item.id;
}

/**
 * Saves changes to an item and bumps its `updatedAt`.
 * @param id The item's id.
 * @param fields The item's new fields. `title` must be non-blank; text is trimmed and values that
 * do not fit the collection's fields dropped. Select entries missing from their field's list are
 * added to it, which saves the collection and bumps its `updatedAt`.
 * @param photo What to do with the item's photo. A replaced or removed photo is deleted.
 * @returns Resolves once saved. Replaced or removed image field photos are deleted too.
 * @throws Error when the item or its collection no longer exists.
 */
export async function updateItem(id: string, fields: ItemFields, photo: PhotoUpdate): Promise<void> {
  const current = await store.getItem(id);
  if (!current) {
    throw new Error('This item no longer exists.');
  }
  const collection = await store.getCollection(current.collectionId);
  if (!collection) {
    throw new Error('This collection no longer exists.');
  }
  const now = Date.now();
  const { imageId, changes } = applyPhotoUpdate(current.imageId, photo);
  const collectionFields = withValueOptions(collection.fields, fields.values);
  const valueUpdate = applyValueUpdates(collectionFields, current.values, fields.values, fields.imageUpdates);
  await store.commit({
    ...mergeImageChanges([changes, valueUpdate.changes]),
    putCollections: listChanges(collection, collectionFields, now),
    putItems: [
      {
        ...current,
        title: fields.title.trim(),
        description: fields.description?.trim() || null,
        imageId,
        values: valueUpdate.values,
        updatedAt: now,
      },
    ],
  });
}

/**
 * Deletes an item with its photo and the photos of its image fields.
 * @param id The item's id.
 * @returns Resolves once deleted.
 */
export async function deleteItem(id: string): Promise<void> {
  const current = await store.getItem(id);
  const collection = current ? await store.getCollection(current.collectionId) : null;
  await store.commit({
    deleteItemIds: [id],
    deleteImageIds: current ? itemImageIds(current, collection?.fields ?? []) : [],
  });
}

/**
 * Gives a URL for displaying a stored photo.
 * @param imageId The image's id.
 * @returns The URL, or null if the image does not exist.
 */
export function imageUrl(imageId: string): Promise<string | null> {
  return store.imageUrl(imageId);
}
