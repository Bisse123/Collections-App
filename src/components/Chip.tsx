import { Pressable, Text } from 'react-native';

import { styles } from '../styles/components/Chip.styles';

interface ChipProps {
  label: string;
  /** Fills the chip with the accent colour, for entries that are picked. */
  selected?: boolean;
  /** Shows a trailing "×" to signal that pressing removes the entry. */
  removable?: boolean;
  /** Name for screen readers and tests when it should say more than `label`. */
  accessibilityLabel?: string;
  /**
   * Makes the chip a checkbox that is ticked when true (and filled like `selected`). Leave out for
   * a plain button or label.
   */
  checked?: boolean;
  onPress?: () => void;
}

/**
 * A rounded label for a list entry. Pressable when `onPress` is given.
 * @param props See `ChipProps`.
 * @returns The chip element.
 */
export function Chip({ label, selected = false, removable = false, accessibilityLabel, checked, onPress }: ChipProps) {
  const filled = selected || checked === true;
  const role = checked !== undefined ? 'checkbox' : onPress ? 'button' : 'text';
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      aria-checked={checked}
      style={({ pressed }) => [styles.chip, filled && styles.chipSelected, pressed && styles.chipPressed]}
    >
      <Text style={[styles.label, filled && styles.labelSelected]}>
        {label}
        {removable ? '  ×' : ''}
      </Text>
    </Pressable>
  );
}
