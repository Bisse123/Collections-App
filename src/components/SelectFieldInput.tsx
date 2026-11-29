import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import type { CustomField } from '../data/types';
import { findOption, normalizeOption, suggestOptions } from '../lib/fields';
import { confirmAsync } from '../platform/dialogs';
import { colors } from '../theme';
import { styles } from '../styles/components/SelectFieldInput.styles';
import { formStyles } from '../styles/form.styles';
import { Chip } from './Chip';

interface SelectFieldInputProps {
  /** A single or multi select field, with every entry the form knows of in its `options`. */
  field: CustomField;
  /** The picked entries, in the order they were picked; at most one for a single select. */
  selected: string[];
  /** Receives the full new list of picked entries. */
  onChange: (selected: string[]) => void;
  /** Called when the user agrees to add a typed entry to the field's list; the parent adds it. */
  onAddOption: (option: string) => void;
}

/**
 * The labelled input for a single or multi select field. Picked entries show as chips that remove
 * the entry when tapped. Typing lists the matching entries from the field's list to pick from.
 * Pressing Enter picks the entry that matches the typed text exactly (ignoring case); when there is
 * none, or when "Add" is tapped, the user is asked whether to add the text to the list, and it is
 * picked if they agree. Picking in a single select replaces the current entry.
 * @param props See `SelectFieldInputProps`.
 * @returns The field element.
 */
export function SelectFieldInput({ field, selected, onChange, onAddOption }: SelectFieldInputProps) {
  const [text, setText] = useState('');
  const multi = field.type === 'multiSelect';
  const options = field.options ?? [];
  const typed = normalizeOption(text);
  const match = findOption(options, typed);
  const suggestions = suggestOptions(options, typed, selected);
  const isNew = typed.length > 0 && match === null;

  /**
   * Picks an entry and clears the typed text.
   * @param option An entry of the field's list.
   * @returns Nothing. Calls `onChange` unless the entry was already picked.
   */
  const pick = (option: string) => {
    setText('');
    if (!selected.includes(option)) {
      onChange(multi ? [...selected, option] : [option]);
    }
  };

  /**
   * Asks whether to add the typed text to the field's list, and picks it if the user agrees.
   * @returns Resolves once the user has answered.
   */
  const addTyped = async () => {
    const option = typed;
    const confirmed = await confirmAsync({
      title: `Add "${option}" to ${field.name}?`,
      message: `"${option}" is not in the list for ${field.name} yet. Add it as a new entry?`,
      confirmLabel: 'Add',
    });
    if (confirmed) {
      onAddOption(option);
      pick(option);
    }
  };

  const handleSubmitEditing = () => {
    if (match) {
      pick(match);
    } else if (isNew) {
      addTyped();
    }
  };

  return (
    <View style={formStyles.field}>
      <Text style={formStyles.label}>{field.name}</Text>
      {selected.length > 0 && (
        <View style={styles.chipRow}>
          {selected.map((option) => (
            <Chip
              key={option}
              label={option}
              selected
              removable
              accessibilityLabel={`Remove ${option} from ${field.name}`}
              onPress={() => onChange(selected.filter((candidate) => candidate !== option))}
            />
          ))}
        </View>
      )}
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={handleSubmitEditing}
        accessibilityLabel={field.name}
        placeholder={multi ? 'Type to add an entry' : selected.length > 0 ? 'Type to change' : 'Type to choose'}
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        returnKeyType="done"
        submitBehavior="submit"
        style={formStyles.input}
      />
      {(suggestions.length > 0 || isNew) && (
        <View style={styles.suggestions}>
          {suggestions.map((option) => (
            <Pressable
              key={option}
              onPress={() => pick(option)}
              accessibilityRole="button"
              accessibilityLabel={`Choose ${option}`}
              style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
            >
              <Text style={styles.suggestionText}>{option}</Text>
            </Pressable>
          ))}
          {isNew && (
            <Pressable
              onPress={addTyped}
              accessibilityRole="button"
              accessibilityLabel={`Add ${typed} to the list`}
              style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
            >
              <Text style={styles.addText}>+ Add “{typed}” to the list</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
