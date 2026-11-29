import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import type { CustomField, FieldType } from '../data/types';
import { cleanOptions, FIELD_TYPES, fieldsProblem, fieldTypeLabel, isSelectType } from '../lib/fields';
import { newId } from '../lib/ids';
import { colors } from '../theme';
import { styles } from '../styles/components/FieldListEditor.styles';
import { formStyles } from '../styles/form.styles';
import { Chip } from './Chip';

interface FieldListEditorProps {
  /** The collection's fields as currently edited, in display order. */
  fields: CustomField[];
  /** Receives the full new field list after a field is added or renamed, or a list entry added. */
  onChange: (fields: CustomField[]) => void;
  /** Called when a field's remove button is tapped; the parent removes it (perhaps after asking). */
  onRemove: (field: CustomField) => void;
  /**
   * Called when a list entry of a select field is tapped; the parent removes it (perhaps after
   * asking).
   */
  onRemoveOption: (field: CustomField, option: string) => void;
}

interface OptionListEditorProps {
  /** A single or multi select field. */
  field: CustomField;
  /** Receives the field's new list after an entry is added. */
  onAdd: (options: string[]) => void;
  /** Called when an entry's chip is tapped. */
  onRemove: (option: string) => void;
}

/**
 * Edits the list of a select field: its entries as chips that remove the entry when tapped, and a
 * text box that adds the typed entry when Enter is pressed (an entry already in the list, ignoring
 * case, is not added again).
 * @param props See `OptionListEditorProps`.
 * @returns The list editor element.
 */
function OptionListEditor({ field, onAdd, onRemove }: OptionListEditorProps) {
  const [draft, setDraft] = useState('');
  const options = field.options ?? [];
  const label = field.name.trim() || 'this field';

  const handleSubmitEditing = () => {
    const updated = cleanOptions([...options, draft]);
    if (updated.length > options.length) {
      onAdd(updated);
    }
    setDraft('');
  };

  return (
    <View style={styles.options}>
      {options.length > 0 ? (
        <View style={styles.optionRow}>
          {options.map((option) => (
            <Chip
              key={option}
              label={option}
              removable
              accessibilityLabel={`Remove ${option} from ${label}`}
              onPress={() => onRemove(option)}
            />
          ))}
        </View>
      ) : (
        <Text style={formStyles.help}>No entries yet. Add them here or while filling in an item.</Text>
      )}
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={handleSubmitEditing}
        accessibilityLabel={`New entry for ${label}`}
        placeholder="Add an entry and press Enter"
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        returnKeyType="done"
        submitBehavior="submit"
        style={[formStyles.input, styles.optionInput]}
      />
    </View>
  );
}

/**
 * Edits a collection's custom fields: rename or remove existing fields, edit the entry lists of
 * select fields, and add new fields by giving a name and picking a type. A field's type cannot be
 * changed once added.
 * @param props See `FieldListEditorProps`.
 * @returns The editor element.
 */
export function FieldListEditor({ fields, onChange, onRemove, onRemoveOption }: FieldListEditorProps) {
  const [draftName, setDraftName] = useState('');
  const [draftType, setDraftType] = useState<FieldType>('singleLineText');

  const draftProblem = draftName.trim() ? fieldsProblem([...fields, { id: '', name: draftName, type: draftType }]) : null;
  const canAdd = draftName.trim().length > 0 && !draftProblem;
  const listProblem = fieldsProblem(fields);

  /**
   * Replaces one field in the list.
   * @param id The id of the field to change.
   * @param change The properties to change.
   * @returns Nothing. Calls `onChange` with the updated list.
   */
  const updateField = (id: string, change: Partial<CustomField>) => {
    onChange(fields.map((candidate) => (candidate.id === id ? { ...candidate, ...change } : candidate)));
  };

  const handleAdd = () => {
    if (!canAdd) {
      return;
    }
    const field: CustomField = { id: newId(), name: draftName.trim(), type: draftType };
    onChange([...fields, isSelectType(draftType) ? { ...field, options: [] } : field]);
    setDraftName('');
  };

  return (
    <View style={styles.container}>
      {fields.length > 0 && (
        <View style={styles.list}>
          {fields.map((field, index) => (
            <View key={field.id} style={styles.field}>
              <View style={styles.row}>
                <TextInput
                  value={field.name}
                  onChangeText={(name) => updateField(field.id, { name })}
                  accessibilityLabel={`Name of field ${index + 1}`}
                  placeholder="Field name"
                  placeholderTextColor={colors.textMuted}
                  style={[formStyles.input, styles.nameInput]}
                />
                <Text style={styles.typeBadge}>{fieldTypeLabel(field.type)}</Text>
                <Pressable
                  onPress={() => onRemove(field)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove field ${field.name.trim() || index + 1}`}
                  hitSlop={8}
                  style={({ pressed }) => [styles.removeButton, pressed && formStyles.pressed]}
                >
                  <Text style={styles.removeText}>×</Text>
                </Pressable>
              </View>
              {isSelectType(field.type) && (
                <OptionListEditor
                  field={field}
                  onAdd={(options) => updateField(field.id, { options })}
                  onRemove={(option) => onRemoveOption(field, option)}
                />
              )}
            </View>
          ))}
          {listProblem && <Text style={formStyles.error}>{listProblem}</Text>}
        </View>
      )}

      <View style={styles.addBox}>
        <TextInput
          value={draftName}
          onChangeText={setDraftName}
          onSubmitEditing={handleAdd}
          accessibilityLabel="New field name"
          placeholder="New field, e.g. Year or Condition"
          placeholderTextColor={colors.textMuted}
          returnKeyType="done"
          submitBehavior="submit"
          style={formStyles.input}
        />
        <View style={styles.types} accessibilityRole="radiogroup" accessibilityLabel="Field type">
          {FIELD_TYPES.map((option) => {
            const selected = option.type === draftType;
            return (
              <Pressable
                key={option.type}
                onPress={() => setDraftType(option.type)}
                accessibilityRole="radio"
                aria-checked={selected}
                style={({ pressed }) => [styles.typeOption, selected && styles.typeOptionSelected, pressed && formStyles.pressed]}
              >
                <Text style={[styles.typeText, selected && styles.typeTextSelected]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {isSelectType(draftType) && (
          <Text style={formStyles.help}>
            {draftType === 'singleSelect'
              ? 'Each item picks one entry from a list.'
              : 'Each item picks any number of entries from a list.'}{' '}
            Typing suggests entries already in the list; anything new is added to the list after you
            confirm.
          </Text>
        )}
        {draftProblem && <Text style={formStyles.error}>{draftProblem}</Text>}
        <Pressable
          onPress={handleAdd}
          disabled={!canAdd}
          accessibilityRole="button"
          style={({ pressed }) => [styles.addButton, !canAdd && styles.addButtonDisabled, pressed && formStyles.pressed]}
        >
          <Text style={styles.addButtonText}>+ Add field</Text>
        </Pressable>
      </View>
    </View>
  );
}
