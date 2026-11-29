import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';

import type { PhotoUpdate } from '../data/collections';
import { preparePhoto } from '../platform/photos';

/** What one photo slot of a form currently shows. */
export interface PhotoSlot {
  /** The stored photo to show, or null when there is none, it was removed, or a new one was picked. */
  savedImageId: string | null;
  /** URI of a newly picked photo, or null when none was picked. */
  pickedUri: string | null;
}

/** The photo state of a form, as returned by `usePhotoPicker`. */
export interface PhotoPicker {
  /**
   * Gives what a slot currently shows.
   * @param key The slot, e.g. `photo` for a record's own photo or a field id for an image field.
   * @returns The slot's stored or newly picked photo.
   */
  slot: (key: string) => PhotoSlot;
  /**
   * Opens the photo library (on the web, the file picker, which on phones also offers the camera).
   * Must be called directly from a tap.
   * @param key The slot to fill.
   * @returns Resolves once the picker closes. A picked photo replaces what the slot showed.
   */
  pickPhoto: (key: string) => Promise<void>;
  /**
   * Clears a slot.
   * @param key The slot to clear.
   */
  removePhoto: (key: string) => void;
  /**
   * Sets the photos already saved for the record being edited.
   * @param imageIds Stored image ids by slot; null or a missing slot means no saved photo.
   */
  setSavedImageIds: (imageIds: Record<string, string | null>) => void;
  /**
   * Converts a slot's photo choice into what the data layer saves. A newly picked photo is shrunk
   * and re-encoded here.
   * @param key The slot.
   * @returns What to do with the slot's stored photo.
   * @throws Error when a picked photo cannot be read.
   */
  getPhotoUpdate: (key: string) => Promise<PhotoUpdate>;
}

/**
 * Holds the photos being chosen in a form, one slot per photo: the one already saved, a newly
 * picked one, or a removal. Nothing is saved until the form saves the results of `getPhotoUpdate`.
 * @returns The form's photo state and the actions that change it.
 */
export function usePhotoPicker(): PhotoPicker {
  const [saved, setSaved] = useState<Record<string, string | null>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [removed, setRemoved] = useState<Record<string, boolean>>({});

  const slot = (key: string): PhotoSlot => {
    const pickedUri = picked[key] ?? null;
    return {
      pickedUri,
      savedImageId: pickedUri || removed[key] ? null : (saved[key] ?? null),
    };
  };

  const pickPhoto = async (key: string) => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!result.canceled && result.assets.length > 0) {
      const uri = result.assets[0].uri;
      setPicked((current) => ({ ...current, [key]: uri }));
      setRemoved((current) => ({ ...current, [key]: false }));
    }
  };

  const removePhoto = (key: string) => {
    setPicked((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    setRemoved((current) => ({ ...current, [key]: true }));
  };

  const setSavedImageIds = useCallback((imageIds: Record<string, string | null>) => setSaved(imageIds), []);

  const getPhotoUpdate = async (key: string): Promise<PhotoUpdate> => {
    const uri = picked[key];
    if (uri) {
      return { kind: 'replace', image: await preparePhoto(uri) };
    }
    return removed[key] ? { kind: 'remove' } : { kind: 'keep' };
  };

  return { slot, pickPhoto, removePhoto, setSavedImageIds, getPhotoUpdate };
}
