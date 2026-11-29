/** The kinds of value a custom field can hold. */
export type FieldType =
  | 'singleLineText'
  | 'multiLineText'
  | 'number'
  | 'date'
  | 'boolean'
  | 'image'
  | 'singleSelect'
  | 'multiSelect';

/**
 * A field the user added to a collection; every item of the collection can fill it in. Its type
 * is fixed once the field is saved.
 */
export interface CustomField {
  /** Unique id; item values are stored under it, so renaming a field keeps its values. */
  id: string;
  /** Display name, unique within the collection (ignoring case). */
  name: string;
  type: FieldType;
  /**
   * The entries items can pick from, in display order, for `singleSelect` and `multiSelect`
   * fields; absent for every other type. Entries are non-blank and unique ignoring case (see
   * `cleanOptions`).
   */
  options?: string[];
}

/**
 * One item's value for a custom field. By field type: `singleLineText` and `multiLineText` hold a non-blank
 * string, `date` a `YYYY-MM-DD` string, `number` a finite number, `boolean` true or false, `image`
 * the id of a stored photo, `singleSelect` one of the field's options, and `multiSelect` a
 * non-empty list of distinct options in the order they were picked.
 */
export type FieldValue = string | number | boolean | string[];

/** A collection's own details. Its items are stored separately. */
export interface Collection {
  /** Unique id that stays the same across devices, exports and imports. */
  id: string;
  name: string;
  /** Id of the collection's own photo, or null when it has none. */
  imageId: string | null;
  /** The custom fields every item of this collection can fill in, in display order. */
  fields: CustomField[];
  createdAt: number;
  /** When the collection's name, photo or fields last changed (ms since epoch). */
  updatedAt: number;
}

/** A collection with the extra figures the home screen shows. */
export interface CollectionSummary extends Collection {
  itemCount: number;
  /**
   * Id of the image shown on the collection's card: its own photo when it has one, otherwise the
   * most recently updated item photo.
   */
  coverImageId: string | null;
}

/** One item in a collection. */
export interface Item {
  /** Unique id that stays the same across devices, exports and imports. */
  id: string;
  collectionId: string;
  title: string;
  description: string | null;
  /** Id of the item's photo, or null when it has none. */
  imageId: string | null;
  /**
   * Values of the collection's custom fields, by field id. Only holds values that match a field
   * of the collection and its type (see `cleanValues`); a field without a value is left out.
   */
  values: Record<string, FieldValue>;
  createdAt: number;
  /** When any of the item's fields last changed (ms since epoch). */
  updatedAt: number;
}

/** A stored photo's file contents. */
export interface StoredImage {
  bytes: Uint8Array;
  /** MIME type such as `image/jpeg`. */
  mimeType: string;
}

/** A set of writes that a store applies all together or not at all. */
export interface StoreChanges {
  putCollections?: Collection[];
  deleteCollectionIds?: string[];
  putItems?: Item[];
  deleteItemIds?: string[];
  putImages?: { id: string; image: StoredImage }[];
  deleteImageIds?: string[];
}

/**
 * Where the app keeps its data. Each platform supplies one implementation; the rest of the app only
 * talks to this interface. Stores do no bookkeeping of their own (timestamps, cascading deletes,
 * unused photos): `src/data/collections.ts` works those out and passes complete changes to `commit`.
 */
export interface CollectionStore {
  /**
   * Lists every collection.
   * @returns All collections, in no particular order.
   */
  listCollections(): Promise<Collection[]>;
  /**
   * Loads one collection.
   * @param id The collection's id.
   * @returns The collection, or null if there is none with that id.
   */
  getCollection(id: string): Promise<Collection | null>;
  /**
   * Lists the items of one collection.
   * @param collectionId The collection's id.
   * @returns Its items, in no particular order. Empty when the collection has none or does not
   * exist.
   */
  listItems(collectionId: string): Promise<Item[]>;
  /**
   * Loads one item.
   * @param id The item's id.
   * @returns The item, or null if there is none with that id.
   */
  getItem(id: string): Promise<Item | null>;
  /**
   * Loads a stored photo's contents.
   * @param id The image's id.
   * @returns The photo, or null if there is none with that id.
   */
  getImage(id: string): Promise<StoredImage | null>;
  /**
   * Gives a URL that an image component can display.
   * @param id The image's id.
   * @returns The URL, or null if there is no image with that id. The URL stays valid until the
   * image is deleted.
   */
  imageUrl(id: string): Promise<string | null>;
  /**
   * Applies a set of writes in one transaction: either all of them are saved or none are.
   * @param changes Records to insert or replace, and ids to delete. Deleting an id that does not
   * exist is not an error.
   * @returns Resolves once the changes are saved.
   */
  commit(changes: StoreChanges): Promise<void>;
}
