import { StyleSheet } from 'react-native';

import { colors, radius, spacing } from '../../theme';

/** Styles for `SelectFieldInput`. */
export const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  suggestions: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  suggestion: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  suggestionPressed: {
    backgroundColor: colors.accentSoft,
  },
  suggestionText: {
    fontSize: 16,
    color: colors.text,
  },
  addText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.accent,
  },
});
