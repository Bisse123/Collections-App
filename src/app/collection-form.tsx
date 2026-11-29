import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { FieldListEditor } from '../components/FieldListEditor';
import { HeaderActions } from '../components/HeaderActions';
import { goBack, headerBack } from '../components/HeaderBack';
import { PhotoField } from '../components/PhotoField';
import {
  createCollection,
  deleteCollection,
  getCollection,
  listItems,
  updateCollection,
} from '../data/collections';
import type { CustomField, Item } from '../data/types';
import { usePhotoPicker } from '../hooks/usePhotoPicker';
import { showSaveError } from '../lib/errors';
import { fieldsProblem } from '../lib/fields';
import { confirmAsync } from '../platform/dialogs';
import { formStyles } from '../styles/form.styles';
import { colors } from '../theme';

const PHOTO = 'photo';

/**
 * Modal for creating a collection, or editing or deleting one when an `id` route param is given.
 * Besides the name and photo, it edits the collection's custom fields. Save and Delete sit in the
 * header.
 * @returns The screen element.
 */
export default function CollectionFormScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const collectionId = params.id ?? null;
  const parent = collectionId === null ? '/' : `/collection/${collectionId}`;

  const [name, setName] = useState('');
  const [fields, setFields] = useState<CustomField[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [saving, setSaving] = useState(false);
  const photo = usePhotoPicker();
  const { setSavedImageIds } = photo;

  useEffect(() => {
    if (collectionId === null) {
      return;
    }
    getCollection(collectionId).then((collection) => {
      if (collection) {
        setName(collection.name);
        setFields(collection.fields);
        setSavedImageIds({ [PHOTO]: collection.imageId });
      }
    });
    listItems(collectionId).then(setItems);
  }, [collectionId, setSavedImageIds]);

  const canSave = name.trim().length > 0 && !fieldsProblem(fields) && !saving;

  const handleSave = async () => {
    if (!canSave) {
      return;
    }
    setSaving(true);
    try {
      const photoUpdate = await photo.getPhotoUpdate(PHOTO);
      if (collectionId === null) {
        const newId = await createCollection(name, photoUpdate, fields);
        router.replace(`/collection/${newId}`);
      } else {
        await updateCollection(collectionId, name, photoUpdate, fields);
        goBack(parent);
      }
    } catch (error) {
      setSaving(false);
      showSaveError(error);
    }
  };

  const handleDelete = async () => {
    if (collectionId === null) {
      return;
    }
    const confirmed = await confirmAsync({
      title: `Delete "${name}"?`,
      message: `This permanently deletes the collection and its ${items.length} ${items.length === 1 ? 'item' : 'items'}, including their photos.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await deleteCollection(collectionId);
      router.dismissTo('/');
    } catch (error) {
      showSaveError(error);
    }
  };

  const handleRemoveField = async (field: CustomField) => {
    const filled = items.filter((item) => item.values[field.id] !== undefined).length;
    if (filled > 0) {
      const confirmed = await confirmAsync({
        title: `Remove "${field.name}"?`,
        message: `${filled} ${filled === 1 ? 'item has' : 'items have'} a value for this field. Saving deletes those values.`,
        confirmLabel: 'Remove',
        destructive: true,
      });
      if (!confirmed) {
        return;
      }
    }
    setFields((current) => current.filter((candidate) => candidate.id !== field.id));
  };

  const handleRemoveOption = async (field: CustomField, option: string) => {
    const used = items.filter((item) => {
      const value = item.values[field.id];
      return Array.isArray(value) ? value.includes(option) : value === option;
    }).length;
    if (used > 0) {
      const confirmed = await confirmAsync({
        title: `Remove "${option}" from ${field.name}?`,
        message: `${used} ${used === 1 ? 'item uses' : 'items use'} this entry. Saving takes it off ${used === 1 ? 'that item' : 'those items'}.`,
        confirmLabel: 'Remove',
        destructive: true,
      });
      if (!confirmed) {
        return;
      }
    }
    setFields((current) =>
      current.map((candidate) =>
        candidate.id === field.id
          ? { ...candidate, options: (candidate.options ?? []).filter((entry) => entry !== option) }
          : candidate,
      ),
    );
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
          title: collectionId === null ? 'New collection' : 'Edit collection',
          headerLeft: headerBack(parent),
          headerRight: () => (
            <HeaderActions
              actions={[
                ...(collectionId === null
                  ? []
                  : [
                      {
                        label: 'Delete',
                        accessibilityLabel: 'Delete collection',
                        onPress: handleDelete,
                        destructive: true,
                        disabled: saving,
                      },
                    ]),
                {
                  label: saving ? 'Saving…' : collectionId === null ? 'Create' : 'Save',
                  onPress: handleSave,
                  disabled: !canSave,
                  primary: true,
                },
              ]}
            />
          ),
        }}
      />

      <View style={formStyles.field}>
        <Text style={formStyles.label}>Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          onSubmitEditing={handleSave}
          placeholder="e.g. Trading cards"
          placeholderTextColor={colors.textMuted}
          autoFocus
          returnKeyType="done"
          accessibilityLabel="Name"
          style={formStyles.input}
        />
      </View>

      <View style={formStyles.field}>
        <Text style={formStyles.label}>Photo</Text>
        <PhotoField
          slot={photo.slot(PHOTO)}
          onPick={() => photo.pickPhoto(PHOTO)}
          onRemove={() => photo.removePhoto(PHOTO)}
        />
      </View>

      <View style={formStyles.field}>
        <Text style={formStyles.label}>Custom fields</Text>
        <Text style={formStyles.help}>
          Every item in this collection gets a title, description and photo. Add fields for
          anything else you want to record. Single and multi select fields pick from a list of
          entries.
        </Text>
        <FieldListEditor
          fields={fields}
          onChange={setFields}
          onRemove={handleRemoveField}
          onRemoveOption={handleRemoveOption}
        />
      </View>
    </ScrollView>
  );
}
