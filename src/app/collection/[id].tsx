import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';

import { Chip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { Fab } from '../../components/Fab';
import { HeaderActions } from '../../components/HeaderActions';
import { headerBack } from '../../components/HeaderBack';
import { Thumbnail } from '../../components/Thumbnail';
import { getCollection, listItems } from '../../data/collections';
import { exportCollection } from '../../data/importExport';
import type { Collection, Item } from '../../data/types';
import { useGridLayout } from '../../hooks/useGridLayout';
import { describeError } from '../../lib/errors';
import { filterItems, itemSummary, searchChoices } from '../../lib/fields';
import { showMessage } from '../../platform/dialogs';
import { saveFile } from '../../platform/files';
import { colors, spacing, tileWidths } from '../../theme';
import { styles } from '../../styles/screens/collection.styles';

/**
 * One collection's items, with a text search and Export and Edit buttons. The search covers titles,
 * descriptions and custom field values, or only the fields the user ticks under "Fields". Portrait
 * windows list the items in one full-width column; landscape windows show as many fixed-width
 * columns as fit.
 * @returns The screen element.
 */
export default function CollectionScreen() {
  const { id: collectionId } = useLocalSearchParams<{ id: string }>();

  const [collection, setCollection] = useState<Collection | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<string[]>([]);
  const [scopeOpen, setScopeOpen] = useState(false);
  const layout = useGridLayout({
    tileWidth: tileWidths.item,
    gap: spacing.sm,
    padding: spacing.lg,
    portraitColumns: 1,
  });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([getCollection(collectionId), listItems(collectionId)]).then(
        ([loadedCollection, loadedItems]) => {
          if (!active) {
            return;
          }
          setCollection(loadedCollection);
          setItems(loadedItems);
          setLoaded(true);
          const keys = new Set(searchChoices(loadedCollection?.fields ?? []).map((choice) => choice.key));
          setScope((current) => current.filter((key) => keys.has(key)));
        },
        (error) => showMessage('Could not load this collection', describeError(error, 'loading')),
      );
      return () => {
        active = false;
      };
    }, [collectionId]),
  );

  const handleExportPress = async () => {
    try {
      const { fileName, bytes } = await exportCollection(collectionId);
      await saveFile(fileName, bytes, 'application/zip');
    } catch (error) {
      showMessage('Could not export', describeError(error, 'exporting'));
    }
  };

  const choices = useMemo(() => searchChoices(collection?.fields ?? []), [collection]);
  const visibleItems = useMemo(
    () => filterItems(items, query, collection?.fields ?? [], scope),
    [items, query, collection, scope],
  );
  const isFiltering = query.trim().length > 0;
  const scopeNames = choices.filter((choice) => scope.includes(choice.key)).map((choice) => choice.name);

  /**
   * Ticks or unticks a field in the search scope.
   * @param key The field's scope key.
   * @returns Nothing. Updates the scope, keeping it in display order.
   */
  const toggleScope = (key: string) => {
    setScope((current) => {
      const next = current.includes(key) ? current.filter((candidate) => candidate !== key) : [...current, key];
      return choices.map((choice) => choice.key).filter((candidate) => next.includes(candidate));
    });
  };

  const header = (
    <View style={styles.filters}>
      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search items"
          placeholderTextColor={colors.textMuted}
          clearButtonMode="while-editing"
          style={styles.search}
        />
        <Pressable
          onPress={() => setScopeOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityLabel="Choose fields to search"
          aria-expanded={scopeOpen}
          style={({ pressed }) => [
            styles.scopeButton,
            scope.length > 0 && styles.scopeButtonActive,
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.scopeButtonText, scope.length > 0 && styles.scopeButtonTextActive]}>
            {scope.length > 0 ? `Fields · ${scope.length}` : 'Fields'}
          </Text>
        </Pressable>
      </View>
      {scopeOpen && (
        <View style={styles.scopePanel}>
          <Text style={styles.scopeHint}>
            Search only in the ticked fields. With none ticked, every field except images and yes/no
            fields is searched.
          </Text>
          <View style={styles.scopeChoices}>
            {choices.map((choice) => (
              <Chip
                key={choice.key}
                label={choice.name}
                checked={scope.includes(choice.key)}
                onPress={() => toggleScope(choice.key)}
              />
            ))}
          </View>
        </View>
      )}
      {scope.length > 0 && (
        <View style={styles.scopeSummary}>
          <Text style={styles.scopeSummaryText} numberOfLines={2}>
            Searching only in {scopeNames.join(', ')}
          </Text>
          <Pressable onPress={() => setScope([])} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>Search all fields</Text>
          </Pressable>
        </View>
      )}
      {isFiltering && items.length > 0 && (
        <Text style={styles.resultCount}>
          Showing {visibleItems.length} of {items.length}
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: collection?.name ?? '',
          headerLeft: headerBack('/'),
          headerRight: () => (
            <HeaderActions
              actions={[
                { label: 'Export', onPress: handleExportPress },
                {
                  label: 'Edit',
                  onPress: () => router.push({ pathname: '/collection-form', params: { id: collectionId } }),
                },
              ]}
            />
          ),
        }}
      />
      <FlatList
        key={`columns-${layout.columns}`}
        numColumns={layout.columns}
        columnWrapperStyle={layout.columns > 1 ? styles.columns : undefined}
        data={visibleItems}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={items.length > 0 ? header : undefined}
        contentContainerStyle={styles.list}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          !loaded ? undefined : items.length === 0 ? (
            <EmptyState title="Nothing here yet" message="Tap + to add the first item." />
          ) : (
            <EmptyState
              title="No matches"
              message={scope.length > 0 ? 'Try a different search or other fields.' : 'Try a different search.'}
            />
          )
        }
        renderItem={({ item }) => {
          const summary = itemSummary(item, collection?.fields ?? []);
          return (
          <Pressable
            style={({ pressed }) => [styles.row, layout.landscape && styles.rowLandscape, pressed && styles.pressed]}
            onPress={() => router.push(`/item/${item.id}`)}
            accessibilityRole="link"
            accessibilityLabel={item.title}
          >
            <Thumbnail imageId={item.imageId} fallbackText={item.title} style={styles.thumb} />
            <View style={styles.rowText}>
              <Text style={styles.title} numberOfLines={1}>
                {item.title}
              </Text>
              {summary ? (
                <Text style={styles.description} numberOfLines={1}>
                  {summary}
                </Text>
              ) : null}
            </View>
          </Pressable>
          );
        }}
      />
      <Fab
        label="Add item"
        onPress={() =>
          router.push({ pathname: '/item-form', params: { collectionId } })
        }
      />
    </View>
  );
}
