import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import type { PhotoSlot } from '../hooks/usePhotoPicker';
import { useImageUrl } from '../hooks/useImageUrl';
import { styles } from '../styles/components/PhotoField.styles';

interface PhotoFieldProps {
  /** What the field shows: a stored photo, a newly picked one, or neither. */
  slot: PhotoSlot;
  /** Called when the box is tapped; should open the photo picker. */
  onPick: () => void;
  /** Called when "Remove" is tapped. */
  onRemove: () => void;
  /** Names the photo in the buttons' accessibility labels ("Add photo", "Change Cover"…). */
  name?: string;
  /** Text shown in the empty box. */
  hint?: string;
}

/**
 * A tappable 4:3 box for a form's photo, at most 320 points wide: shows the photo, or a hint when
 * there is none, with a "Remove" link below it when there is a photo.
 * @param props See `PhotoFieldProps`.
 * @returns The photo field element.
 */
export function PhotoField({ slot, onPick, onRemove, name = 'photo', hint = '+ Add photo (optional)' }: PhotoFieldProps) {
  const savedUrl = useImageUrl(slot.savedImageId);
  const previewUri = slot.pickedUri ?? savedUrl;
  const hasPhoto = Boolean(slot.pickedUri || slot.savedImageId);
  return (
    <View style={styles.container}>
      <Pressable
        onPress={onPick}
        accessibilityRole="button"
        accessibilityLabel={hasPhoto ? `Change ${name}` : `Add ${name}`}
        style={({ pressed }) => [styles.box, pressed && styles.pressed]}
      >
        {previewUri ? (
          <Image source={{ uri: previewUri }} style={styles.image} contentFit="cover" />
        ) : hasPhoto ? null : (
          <Text style={styles.hint}>{hint}</Text>
        )}
      </Pressable>
      {hasPhoto && (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${name}`}
          hitSlop={8}
          style={styles.removeButton}
        >
          <Text style={styles.removeText}>Remove</Text>
        </Pressable>
      )}
    </View>
  );
}
