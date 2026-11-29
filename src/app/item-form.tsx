import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { CustomFieldInput } from '../components/CustomFieldInput';
import { HeaderActions } from '../components/HeaderActions';
import { goBack, headerBack } from '../components/HeaderBack';
import { PhotoField } from '../components/PhotoField';
import { createItem, getCollection, getItem, updateItem, type PhotoUpdate } from '../data/collections';
import type { CustomField, FieldValue } from '../data/types';
import { usePhotoPicker } from '../hooks/usePhotoPicker';
import { showSaveError } from '../lib/errors';
import { cleanOptions, draftProblem, draftToValue, valueToDraft, type FieldDraft } from '../lib/fields';
import { formStyles } from '../styles/form.styles';
import { colors } from '../theme';

const PHOTO = 'photo';

/**
 * Modal for adding an item to a collection, or editing one when an `itemId` route param is given.
 * Requires a `collectionId` route param. Shows the built-in fields followed by the collection's
 * custom fields; Save sits in the header.
 * @returns The screen element.
 */
export default function ItemFormScreen() {
  const params = useLocalSearchParams<{ collectionId: string; itemId?: string }>();
  const collectionId = params.collectionId;
  const itemId = params.itemId ?? null;
  const parent = itemId === null ? `/collection/${collectionId}` : `/item/${itemId}`;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<CustomField[]>([]);
  const [drafts, setDrafts] = useState<Record<string, FieldDraft>>({});
  const [saving, setSaving] = useState(false);
  const photo = usePhotoPicker();
  const { setSavedImageIds } = photo;

  useEffect(() => {
    let active = true;
    Promise.all([
      getCollection(collectionId),
      itemId === null ? Promise.resolve(null) : getItem(itemId),
    ]).then(([collection, item]) => {
      if (!active) {
        return;
      }
      const collectionFields = collection?.fields ?? [];
      setFields(collectionFields);
      if (!item) {
        return;
      }
      setTitle(item.title);
      setDescription(item.description ?? '');
      const savedImages: Record<string, string | null> = { [PHOTO]: item.imageId };
      const loadedDrafts: Record<string, FieldDraft> = {};
      for (const field of collectionFields) {
        const value = item.values[field.id];
        if (field.type === 'image') {
          savedImages[field.id] = typeof value === 'string' ? value : null;
        } else {
          loadedDrafts[field.id] = valueToDraft(field, value);
        }
      }
      setSavedImageIds(savedImages);
      setDrafts(loadedDrafts);
    });
    return () => {
      active = false;
    };
  }, [collectionId, itemId, setSavedImageIds]);

  /**
   * Gives the form's draft for a field.
   * @param field A non-image field.
   * @returns The edited draft, or the empty draft when the field has not been touched.
   */
  const draftFor = (field: CustomField): FieldDraft => drafts[field.id] ?? valueToDraft(field, undefined);

  /**
   * Adds an entry to a select field's list in this form. Saving the item saves the entry to the
   * collection.
   * @param fieldId The select field's id.
   * @param option The new entry.
   * @returns Nothing. Updates the form's copy of the collection's fields.
   */
  const addOption = (fieldId: string, option: string) => {
    setFields((current) =>
      current.map((field) =>
        field.id === fieldId ? { ...field, options: cleanOptions([...(field.options ?? []), option]) } : field,
      ),
    );
  };

  const hasProblems = fields.some((field) => field.type !== 'image' && draftProblem(field, draftFor(field)));
  const canSave = title.trim().length > 0 && !hasProblems && !saving;

  const handleSave = async () => {
    if (!canSave) {
      return;
    }
    setSaving(true);
    try {
      const values: Record<string, FieldValue> = {};
      const imageUpdates: Record<string, PhotoUpdate> = {};
      for (const field of fields) {
        if (field.type === 'image') {
          imageUpdates[field.id] = await photo.getPhotoUpdate(field.id);
        } else {
          const value = draftToValue(field, draftFor(field));
          if (value !== null) {
            values[field.id] = value;
          }
        }
      }
      const photoUpdate = await photo.getPhotoUpdate(PHOTO);
      const itemFields = { title, description: description.trim() || null, values, imageUpdates };
      if (itemId === null) {
        await createItem(collectionId, itemFields, photoUpdate);
      } else {
        await updateItem(itemId, itemFields, photoUpdate);
      }
      goBack(parent);
    } catch (error) {
      setSaving(false);
      showSaveError(error);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={formStyles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen
        options={{
          title: itemId === null ? 'New item' : 'Edit item',
          headerLeft: headerBack(parent),
          headerRight: () => (
            <HeaderActions
              actions={[{ label: saving ? 'Saving…' : 'Save', onPress: handleSave, disabled: !canSave, primary: true }]}
            />
          ),
        }}
      />

      <View style={formStyles.field}>
        <Text style={formStyles.label}>Title</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          accessibilityLabel="Title"
          placeholder="Required"
          placeholderTextColor={colors.textMuted}
          style={formStyles.input}
        />
      </View>

      <View style={formStyles.field}>
        <Text style={formStyles.label}>Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          accessibilityLabel="Description"
          placeholder="Optional"
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
          style={[formStyles.input, formStyles.multiline]}
        />
      </View>

      {fields.map((field) =>
        field.type === 'image' ? (
          <View key={field.id} style={formStyles.field}>
            <Text style={formStyles.label}>{field.name}</Text>
            <PhotoField
              slot={photo.slot(field.id)}
              onPick={() => photo.pickPhoto(field.id)}
              onRemove={() => photo.removePhoto(field.id)}
              name={field.name}
              hint="+ Add image"
            />
          </View>
        ) : (
          <CustomFieldInput
            key={field.id}
            field={field}
            draft={draftFor(field)}
            onChange={(draft) => setDrafts((current) => ({ ...current, [field.id]: draft }))}
            onAddOption={(option) => addOption(field.id, option)}
          />
        ),
      )}

      <View style={formStyles.field}>
        <Text style={formStyles.label}>Photo</Text>
        <PhotoField
          slot={photo.slot(PHOTO)}
          onPick={() => photo.pickPhoto(PHOTO)}
          onRemove={() => photo.removePhoto(PHOTO)}
        />
      </View>
    </ScrollView>
  );
}
