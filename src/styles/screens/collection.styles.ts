import { StyleSheet } from 'react-native';

import { colors, radius, spacing, tileWidths } from '../../theme';

/** Styles for the collection screen (item list and search). */
export const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  list: {
    padding: spacing.lg,
    paddingBottom: 120,
    gap: spacing.sm,
  },
  filters: {
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  search: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  scopeButton: {
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
  },
  scopeButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  scopeButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  scopeButtonTextActive: {
    color: colors.surface,
  },
  scopePanel: {
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  scopeHint: {
    fontSize: 13,
    color: colors.textMuted,
  },
  scopeChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  scopeSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  scopeSummaryText: {
    flex: 1,
    fontSize: 13,
    color: colors.textMuted,
  },
  link: {
    fontSize: 14,
    color: colors.accent,
  },
  resultCount: {
    fontSize: 13,
    color: colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowLandscape: {
    width: tileWidths.item,
  },
  columns: {
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.8,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  description: {
    fontSize: 14,
    color: colors.textMuted,
  },
});
