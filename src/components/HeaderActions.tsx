import { Pressable, Text, View } from 'react-native';

import { styles } from '../styles/components/HeaderActions.styles';

/** One text button in a screen header. */
export interface HeaderAction {
  /** The visible text. */
  label: string;
  onPress: () => void;
  /** Name for screen readers and tests when it should say more than `label`. */
  accessibilityLabel?: string;
  /** Greys the button out and ignores taps. */
  disabled?: boolean;
  /** Shows the button in the danger colour, for deleting. */
  destructive?: boolean;
  /** Shows the label in bold, for the screen's main action such as Save. */
  primary?: boolean;
}

/**
 * A row of text buttons for the right side of a screen header (Import, Export, Edit, Delete,
 * Save…).
 * @param props `actions` lists the buttons from left to right.
 * @returns The button row element.
 */
export function HeaderActions({ actions }: { actions: HeaderAction[] }) {
  return (
    <View style={styles.row}>
      {actions.map((action) => (
        <Pressable
          key={action.accessibilityLabel ?? action.label}
          onPress={action.onPress}
          disabled={action.disabled}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          aria-disabled={action.disabled}
          style={({ pressed }) => [action.disabled && styles.disabled, pressed && styles.pressed]}
        >
          <Text style={[styles.text, action.destructive && styles.destructive, action.primary && styles.primary]}>
            {action.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
