import { Switch, Text, TextInput, View } from 'react-native';

import type { CustomField } from '../data/types';
import { draftProblem, isSelectType, type FieldDraft } from '../lib/fields';
import { colors } from '../theme';
import { formStyles } from '../styles/form.styles';
import { SelectFieldInput } from './SelectFieldInput';

interface CustomFieldInputProps {
  /** The field to edit. Image fields are not handled here; use `PhotoField` for them. */
  field: CustomField;
  /** The form's current draft for the field. */
  draft: FieldDraft;
  /** Receives every new draft. */
  onChange: (draft: FieldDraft) => void;
  /** For select fields: called when the user agrees to add a typed entry to the field's list. */
  onAddOption: (option: string) => void;
}

/**
 * The labelled input for one custom field of an item: a text box (multi-line for long text, a
 * numeric keyboard for numbers, a `YYYY-MM-DD` hint for dates), a switch for yes/no fields, or a
 * `SelectFieldInput` for select fields. Shows what to fix under the input when the draft is invalid.
 * @param props See `CustomFieldInputProps`.
 * @returns The field element.
 */
export function CustomFieldInput({ field, draft, onChange, onAddOption }: CustomFieldInputProps) {
  const problem = draftProblem(field, draft);

  if (isSelectType(field.type)) {
    return (
      <SelectFieldInput
        field={field}
        selected={Array.isArray(draft) ? draft : []}
        onChange={onChange}
        onAddOption={onAddOption}
      />
    );
  }

  if (field.type === 'boolean') {
    return (
      <View style={formStyles.field}>
        <Text style={formStyles.label}>{field.name}</Text>
        <View style={formStyles.switchRow}>
          <Switch
            value={draft === true}
            onValueChange={onChange}
            accessibilityLabel={field.name}
            trackColor={{ true: colors.accent, false: colors.border }}
          />
          <Text style={formStyles.switchText}>{draft === true ? 'Yes' : 'No'}</Text>
        </View>
      </View>
    );
  }

  const text = typeof draft === 'string' ? draft : '';
  const isNumber = field.type === 'number';
  const isDate = field.type === 'date';
  const isLong = field.type === 'multiLineText';
  return (
    <View style={formStyles.field}>
      <Text style={formStyles.label}>{field.name}</Text>
      <TextInput
        value={text}
        onChangeText={onChange}
        accessibilityLabel={field.name}
        placeholder={isDate ? 'YYYY-MM-DD' : isNumber ? '0' : 'Optional'}
        placeholderTextColor={colors.textMuted}
        inputMode={isNumber ? 'decimal' : undefined}
        autoCorrect={!isNumber && !isDate}
        multiline={isLong}
        textAlignVertical={isLong ? 'top' : undefined}
        style={[
          formStyles.input,
          isLong && formStyles.multiline,
          (isNumber || isDate) && formStyles.short,
          problem !== null && formStyles.inputInvalid,
        ]}
      />
      {problem && <Text style={formStyles.error}>{problem}</Text>}
    </View>
  );
}
