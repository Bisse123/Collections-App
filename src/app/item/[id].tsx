import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { EmptyState } from '../../components/EmptyState';
import { FieldValueView } from '../../components/FieldValueView';
import { HeaderActions } from '../../components/HeaderActions';
import { goBack, headerBack } from '../../components/HeaderBack';
import { deleteItem, getCollection, getItem } from '../../data/collections';
import type { CustomField, Item } from '../../data/types';
import { useImageUrl } from '../../hooks/useImageUrl';
import { showSaveError } from '../../lib/errors';
import { confirmAsync } from '../../platform/dialogs';
import { styles } from '../../styles/screens/item.styles';

/**
 * Full view of one item: photo, title, description and custom field values, with Delete and Edit
 * in the header.
 * @returns The screen element.
 */
export default function ItemScreen() {
  const { id: itemId } = useLocalSearchParams<{ id: string }>();

  const [item, setItem] = useState<Item | null>(null);
  const [fields, setFields] = useState<CustomField[]>([]);
  const [loaded, setLoaded] = useState(false);
  const imageUrl = useImageUrl(item?.imageId ?? null);
  const parent = item ? `/collection/${item.collectionId}` : '/';

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getItem(itemId).then(async (loadedItem) => {
        const collection = loadedItem ? await getCollection(loadedItem.collectionId) : null;
        if (active) {
          setItem(loadedItem);
          setFields(collection?.fields ?? []);
          setLoaded(true);
        }
      });
      return () => {
        active = false;
      };
    }, [itemId]),
  );

  const handleDelete = async () => {
    if (!item) {
      return;
    }
    const confirmed = await confirmAsync({
      title: `Delete "${item.title}"?`,
      message: 'This permanently deletes the item and its photos.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await deleteItem(item.id);
      goBack(parent);
    } catch (error) {
      showSaveError(error);
    }
  };

  const handleEdit = () => {
    if (item) {
      router.push({ pathname: '/item-form', params: { collectionId: item.collectionId, itemId: item.id } });
    }
  };

  if (loaded && !item) {
    return <EmptyState title="Item not found" message="It may have been deleted." />;
  }

  return (
    <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <Stack.Screen
        options={{
          title: '',
          headerLeft: headerBack(parent),
          headerRight: () => (
            <HeaderActions
              actions={[
                {
                  label: 'Delete',
                  accessibilityLabel: 'Delete item',
                  onPress: handleDelete,
                  destructive: true,
                  disabled: !item,
                },
                { label: 'Edit', onPress: handleEdit, disabled: !item },
              ]}
            />
          ),
        }}
      />
      {item && (
        <>
          {item.imageId && (
            <Image
              source={imageUrl ? { uri: imageUrl } : undefined}
              style={styles.image}
              contentFit="cover"
              transition={150}
              accessibilityLabel={`Photo of ${item.title}`}
            />
          )}
          <Text style={styles.title} accessibilityRole="header">
            {item.title}
          </Text>
          {item.description ? <Text style={styles.description}>{item.description}</Text> : null}
          {fields.length > 0 && (
            <View style={styles.fields}>
              {fields.map((field) => (
                <FieldValueView key={field.id} field={field} value={item.values[field.id]} />
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}
