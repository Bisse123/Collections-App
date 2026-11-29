import { StyleSheet } from 'react-native';

import { colors, spacing } from '../../theme';

/** Styles for `HeaderActions`. */
export const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  text: {
    color: colors.accent,
    fontSize: 16,
  },
  primary: {
    fontWeight: '700',
  },
  destructive: {
    color: colors.danger,
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.6,
  },
});
