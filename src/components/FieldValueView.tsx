import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import type { CustomField, FieldValue } from '../data/types';
import { useImageUrl } from '../hooks/useImageUrl';
import { fieldValueText } from '../lib/fields';
import { styles } from '../styles/components/FieldValueView.styles';
import { Chip } from './Chip';

interface FieldValueViewProps {
  field: CustomField;
  /** The item's value for the field, or undefined when it has none. */
  value: FieldValue | undefined;
}

/**
 * Shows one custom field of an item: its name above its value, above the photo for an image
 * field, or above a row of chips for a multi select.
 * @param props See `FieldValueViewProps`.
 * @returns The element, or null when the field has no value (yes/no fields always show Yes or No).
 */
export function FieldValueView({ field, value }: FieldValueViewProps) {
  const imageUrl = useImageUrl(field.type === 'image' && typeof value === 'string' ? value : null);
  const text = fieldValueText(field, value);
  if (field.type === 'image' ? value === undefined : !text) {
    return null;
  }
  return (
    <View style={styles.container}>
      <Text style={styles.name}>{field.name}</Text>
      {field.type === 'image' ? (
        <Image
          source={imageUrl ? { uri: imageUrl } : undefined}
          style={styles.image}
          contentFit="cover"
          transition={150}
          accessibilityLabel={field.name}
        />
      ) : Array.isArray(value) ? (
        <View style={styles.chipRow}>
          {value.map((option) => (
            <Chip key={option} label={option} />
          ))}
        </View>
      ) : (
        <Text style={styles.value} selectable>
          {text}
        </Text>
      )}
    </View>
  );
}
