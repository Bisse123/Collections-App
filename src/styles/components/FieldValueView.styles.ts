import { StyleSheet } from 'react-native';

import { colors, radius, spacing } from '../../theme';

/** Styles for `FieldValueView`. */
export const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  name: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  value: {
    fontSize: 16,
    lineHeight: 23,
    color: colors.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  image: {
    width: '100%',
    maxWidth: 320,
    aspectRatio: 4 / 3,
    borderRadius: radius.md,
    backgroundColor: colors.placeholder,
  },
});
