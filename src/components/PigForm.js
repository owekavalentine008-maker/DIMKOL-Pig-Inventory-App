import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { canCreatePig, canEditPigField } from '../lib/permissions';

const sexes = ['Sow', 'Boar', 'Gilt', 'Barrow'];

export default function PigForm({ initialPig, onSubmit, saving, role, scopeData, syncToServer = false }) {
  const [values, setValues] = useState({
    tagId: initialPig?.tag_id || '',
    name: initialPig?.name || '',
    breed: initialPig?.breed || '',
    sex: initialPig?.sex || 'Sow',
    dateOfBirth: initialPig?.date_of_birth || '',
    weightKg: initialPig?.weight_kg == null ? '' : String(initialPig.weight_kg),
    source: initialPig?.source || '',
    pen: initialPig?.pen || '',
  });
  const [validationError, setValidationError] = useState('');
  const parsedScope = typeof scopeData === 'string' ? JSON.parse(scopeData || '{}') : scopeData;
  const assignedPens = Array.isArray(parsedScope?.pens) ? parsedScope.pens : [];

  function updateField(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function canEditField(field) {
    return initialPig?.id ? canEditPigField(role, field) : canCreatePig(role);
  }

  function submit() {
    const tagId = values.tagId.trim();
    const breed = values.breed.trim();
    if (!tagId || !breed) {
      setValidationError('Tag ID and breed are required.');
      return;
    }

    const birthDate = values.dateOfBirth.trim();
    if (birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
      setValidationError('Enter date of birth as YYYY-MM-DD.');
      return;
    }
    if (birthDate) {
      const parsed = new Date(`${birthDate}T00:00:00.000Z`);
      if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== birthDate) {
        setValidationError('Enter a valid date of birth.');
        return;
      }
    }

    const weight = values.weightKg.trim();
    if (weight && (!Number.isFinite(Number(weight)) || Number(weight) <= 0)) {
      setValidationError('Weight must be a number greater than zero.');
      return;
    }

    setValidationError('');
    onSubmit({ ...values, tagId, breed, id: initialPig?.id });
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.field}>
        <Text style={styles.label}>Tag ID <Text style={styles.required}>*</Text></Text>
        <TextInput editable={canEditField('tagId')} value={values.tagId} onChangeText={(text) => updateField('tagId', text)} placeholder="e.g. DIM-001" placeholderTextColor="#9AA49D" autoCapitalize="characters" style={[styles.input, !canEditField('tagId') && styles.readOnly]} />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Pig name</Text>
        <TextInput editable={canEditField('name')} value={values.name} onChangeText={(text) => updateField('name', text)} placeholder="Optional name" placeholderTextColor="#9AA49D" style={[styles.input, !canEditField('name') && styles.readOnly]} />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Breed <Text style={styles.required}>*</Text></Text>
        <TextInput editable={canEditField('breed')} value={values.breed} onChangeText={(text) => updateField('breed', text)} placeholder="e.g. Large White" placeholderTextColor="#9AA49D" style={[styles.input, !canEditField('breed') && styles.readOnly]} />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Sex</Text>
        <View style={styles.options}>
          {sexes.map((sex) => (
            <Pressable key={sex} disabled={!canEditField('sex')} onPress={() => updateField('sex', sex)} style={[styles.option, values.sex === sex && styles.optionSelected, !canEditField('sex') && styles.readOnly]}>
              <Text style={[styles.optionText, values.sex === sex && styles.optionTextSelected]}>{sex}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.twoColumns}>
        <View style={[styles.field, styles.column]}>
          <Text style={styles.label}>Date of birth</Text>
          <TextInput editable={canEditField('dateOfBirth')} value={values.dateOfBirth} onChangeText={(text) => updateField('dateOfBirth', text)} placeholder="YYYY-MM-DD" placeholderTextColor="#9AA49D" style={[styles.input, !canEditField('dateOfBirth') && styles.readOnly]} maxLength={10} />
        </View>
        <View style={[styles.field, styles.column]}>
          <Text style={styles.label}>Weight (kg)</Text>
          <TextInput editable={canEditField('weightKg')} value={values.weightKg} onChangeText={(text) => updateField('weightKg', text)} placeholder="e.g. 24.5" placeholderTextColor="#9AA49D" style={[styles.input, !canEditField('weightKg') && styles.readOnly]} keyboardType="decimal-pad" />
        </View>
      </View>
      <View style={styles.twoColumns}>
        <View style={[styles.field, styles.column]}>
          <Text style={styles.label}>Source</Text>
          <TextInput editable={canEditField('source')} value={values.source} onChangeText={(text) => updateField('source', text)} placeholder="Born here, purchased..." placeholderTextColor="#9AA49D" style={[styles.input, !canEditField('source') && styles.readOnly]} />
        </View>
        <View style={[styles.field, styles.column]}>
          <Text style={styles.label}>{role === 'pen_supervisor' ? 'Assigned pen' : 'Pen / location'}</Text>
          <TextInput editable={canEditField('pen')} value={values.pen} onChangeText={(text) => updateField('pen', text)} placeholder="e.g. Barn A · Pen 2" placeholderTextColor="#9AA49D" style={[styles.input, !canEditField('pen') && styles.readOnly]} />
        </View>
      </View>
      {role === 'pen_supervisor' && assignedPens.length ? (
        <Text style={styles.scopeNote}>You can only use: {assignedPens.join(', ')}</Text>
      ) : null}
      {role === 'worker' ? <Text style={styles.scopeNote}>Your role can update weight, source and pen only.</Text> : null}
      {validationError ? <Text style={styles.error}>{validationError}</Text> : null}
      <Pressable onPress={submit} disabled={saving} style={[styles.submitButton, saving && styles.disabled]}>
        <Text style={styles.submitText}>{saving ? 'Saving...' : initialPig ? 'Save changes' : 'Register pig'}</Text>
      </Pressable>
      <Text style={styles.formNote}>
        {syncToServer ? 'Records sync with your shared farm inventory.' : 'Records are saved to this device’s offline database.'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 35, maxWidth: 680, width: '100%', alignSelf: 'center' },
  field: { marginBottom: 15 },
  label: { color: '#39483E', fontSize: 11, fontWeight: '700', marginBottom: 7 },
  required: { color: '#B65D4D' },
  input: { minHeight: 45, borderWidth: 1, borderColor: '#E1E7E0', backgroundColor: '#FFFFFF', borderRadius: 11, paddingHorizontal: 12, color: '#1C2A22', fontSize: 12 },
  readOnly: { backgroundColor: '#F1F3EF', opacity: 0.75 },
  options: { flexDirection: 'row', flexWrap: 'wrap' },
  option: { paddingHorizontal: 13, paddingVertical: 9, backgroundColor: '#FFFFFF', borderColor: '#E1E7E0', borderWidth: 1, borderRadius: 9, marginRight: 7, marginBottom: 5 },
  optionSelected: { backgroundColor: '#E9F1EA', borderColor: '#246B4A' },
  optionText: { color: '#65736A', fontSize: 11, fontWeight: '600' },
  optionTextSelected: { color: '#246B4A' },
  twoColumns: { flexDirection: 'row', justifyContent: 'space-between' },
  column: { width: '48%' },
  error: { color: '#A93D37', fontSize: 11, marginBottom: 12 },
  submitButton: { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#246B4A', marginTop: 4 },
  submitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  formNote: { color: '#88938B', fontSize: 10, textAlign: 'center', marginTop: 11 },
  scopeNote: { color: '#617067', fontSize: 9, lineHeight: 14, marginBottom: 10 },
});
