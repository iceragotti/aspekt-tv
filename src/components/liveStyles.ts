import { StyleSheet } from 'react-native';
import { aspectTheme } from '../aspectTheme';

const { colors, radius, spacing, typography } = aspectTheme;

export const liveStyles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  heading: { color: colors.textPrimary, fontSize: typography.sectionTitle, fontWeight: typography.weight.heavy },
  text: { color: colors.textSecondary, fontSize: typography.bodyLarge },
  input: {
    minHeight: 44,
    padding: spacing.sm,
    borderRadius: radius.sm,
    borderColor: colors.border,
    borderWidth: 1,
    color: colors.textPrimary,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  primaryButton: {
    backgroundColor: colors.accent,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 44,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
  },
  secondaryButton: { backgroundColor: colors.accentSoft, borderColor: colors.border, borderWidth: 1 },
  disabled: { opacity: 0.55 },
  primaryText: { color: colors.textPrimary, fontSize: typography.body, fontWeight: typography.weight.heavy },
});
