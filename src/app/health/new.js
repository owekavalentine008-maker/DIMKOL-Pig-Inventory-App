import { useCallback, useState } from 'react';
import { Link, router, useFocusEffect } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AccessNotice from '../../components/AccessNotice';
import { getPigs, saveHealthRecord } from '../../lib/database';
import { useSession } from '../../lib/SessionContext';
import { canCreateHealthRecord, canCreatePig, getHealthRecordTypes, canViewModule } from '../../lib/permissions';

const recordTypes = [
  { value: 'vaccination', label: 'Vaccination' },
  { value: 'medication', label: 'Medication' },
  { value: 'illness', label: 'Illness' },
  { value: 'vet_visit', label: 'Vet visit' },
  { value: 'observation', label: 'Observation' },
];

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default function NewHealthRecordScreen() {
  const { role, scopeData } = useSession();
  const access = { role, scopeData };
  const [pigs, setPigs] = useState([]);
  const [pigId, setPigId] = useState('');
  const [recordType, setRecordType] = useState('');
  const [title, setTitle] = useState('');
  const [recordedOn, setRecordedOn] = useState(today);
  const [dueOn, setDueOn] = useState('');
  const [provider, setProvider] = useState('');
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [validationError, setValidationError] = useState('');
  const allowedTypes = getHealthRecordTypes(role);
  const activeRecordType = allowedTypes.includes(recordType) ? recordType : allowedTypes[0];
  const availableRecordTypes = recordTypes.filter((type) => allowedTypes.includes(type.value));

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getPigs('', false, { role, scopeData })
        .then((records) => {
          if (active) {
            setPigs(records);
            setPigId((current) => current || (records[0] ? String(records[0].id) : ''));
          }
        })
        .catch((error) => { if (active) setLoadError(error.message || 'Could not load pigs.'); });
      return () => { active = false; };
    }, [role, scopeData])
  );

  async function submit() {
    if (!activeRecordType || !canCreateHealthRecord(role, activeRecordType)) {
      setValidationError('Your farm role does not allow creating this health record.');
      return;
    }
    if (!pigId) {
      setValidationError('Register an active pig before adding a health record.');
      return;
    }
    if (!title.trim()) {
      setValidationError('Enter a record name.');
      return;
    }
    if (!isValidDate(recordedOn)) {
      setValidationError('Enter a valid record date as YYYY-MM-DD.');
      return;
    }
    if (dueOn && !isValidDate(dueOn)) {
      setValidationError('Enter a valid due date as YYYY-MM-DD.');
      return;
    }
    if (dueOn && dueOn < recordedOn) {
      setValidationError('Next due date cannot be before the record date.');
      return;
    }

    setSaving(true);
    setValidationError('');
    try {
      await saveHealthRecord({ pigId, recordType: activeRecordType, title, recordedOn, dueOn, provider, details }, access);
      router.replace('/(tabs)/health');
    } catch (error) {
      Alert.alert('Could not save record', error.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (!canViewModule(role, 'health') || allowedTypes.length === 0) {
    return <AccessNotice title="Health record entry is restricted" />;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>HERD CARE</Text>
          <Text style={styles.title}>New health record</Text>
        </View>
        <Pressable accessibilityLabel="Close form" onPress={() => router.back()} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Pig <Text style={styles.required}>*</Text></Text>
        {pigs.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pigPicker}>
            {pigs.map((pig) => (
              <Pressable key={pig.id} onPress={() => setPigId(String(pig.id))} style={[styles.pigOption, pigId === String(pig.id) && styles.pigOptionSelected]}>
                <Text style={[styles.pigOptionTag, pigId === String(pig.id) && styles.selectedText]}>{pig.tag_id}</Text>
                <Text style={[styles.pigOptionName, pigId === String(pig.id) && styles.selectedText]}>{pig.name || pig.breed}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.emptyPigNotice}>
            <Text style={styles.hint}>{loadError || 'No active pigs found. Add a pig to your inventory first.'}</Text>
            {canCreatePig(role) ? <Link href="/pig/new" style={styles.registerLink}>Register a pig  →</Link> : null}
          </View>
        )}

        <Text style={styles.label}>Record type</Text>
        <View style={styles.typeOptions}>
          {availableRecordTypes.map((type) => (
            <Pressable key={type.value} onPress={() => setRecordType(type.value)} style={[styles.typeOption, activeRecordType === type.value && styles.typeOptionSelected]}>
              <Text style={[styles.typeText, activeRecordType === type.value && styles.selectedText]}>{type.label}</Text>
            </Pressable>
          ))}
        </View>

        <Field label="Name / vaccine / treatment" value={title} onChangeText={setTitle} placeholder="e.g. Hog cholera vaccine" />
        <View style={styles.columns}>
          <View style={styles.column}>
            <Field label="Date recorded" value={recordedOn} onChangeText={setRecordedOn} placeholder="YYYY-MM-DD" maxLength={10} />
          </View>
          <View style={styles.column}>
            <Field label="Next due (optional)" value={dueOn} onChangeText={setDueOn} placeholder="YYYY-MM-DD" maxLength={10} />
          </View>
        </View>
        <Field label="Vet / provider (optional)" value={provider} onChangeText={setProvider} placeholder="Name of veterinarian" />
        <Field label="Notes (optional)" value={details} onChangeText={setDetails} placeholder="Dose, symptoms, outcome..." multiline />
        {validationError ? <Text accessibilityRole="alert" style={styles.error}>{validationError}</Text> : null}
        <Pressable onPress={submit} disabled={saving} style={[styles.submitButton, saving && styles.disabled]}>
          <Text style={styles.submitText}>{saving ? 'Saving...' : 'Save health record'}</Text>
        </Pressable>
        <Text style={styles.storageNote}>Saved to this device&apos;s local database.</Text>
      </ScrollView>
    </View>
  );
}

function Field({ label, ...inputProps }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput {...inputProps} style={[styles.input, inputProps.multiline && styles.multiline]} placeholderTextColor="#9AA49D" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2', paddingTop: 17 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#E8ECE6' },
  headerCopy: { flex: 1 },
  eyebrow: { color: '#246B4A', fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#1C2A22', fontSize: 21, fontWeight: '700', marginTop: 4 },
  close: { width: 35, height: 35, borderRadius: 12, backgroundColor: '#E9EEE8', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#516057', fontSize: 24, lineHeight: 26 },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 32, maxWidth: 680, width: '100%', alignSelf: 'center' },
  label: { color: '#39483E', fontSize: 10, fontWeight: '700', marginBottom: 7 },
  required: { color: '#B65D4D' },
  pigPicker: { marginBottom: 16, flexGrow: 0 },
  pigOption: { minWidth: 95, padding: 9, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 10, marginRight: 7 },
  pigOptionSelected: { backgroundColor: '#E9F1EA', borderColor: '#246B4A' },
  pigOptionTag: { color: '#25352B', fontSize: 10, fontWeight: '700' },
  pigOptionName: { color: '#79857D', fontSize: 8, marginTop: 4 },
  selectedText: { color: '#246B4A' },
  typeOptions: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 9 },
  typeOption: { paddingHorizontal: 9, paddingVertical: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 9, marginRight: 6, marginBottom: 6 },
  typeOptionSelected: { backgroundColor: '#E9F1EA', borderColor: '#246B4A' },
  typeText: { color: '#647168', fontSize: 9, fontWeight: '600' },
  field: { marginBottom: 13 },
  input: { minHeight: 43, borderWidth: 1, borderColor: '#E1E7E0', backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 11, color: '#1C2A22', fontSize: 11 },
  multiline: { minHeight: 78, paddingTop: 10, textAlignVertical: 'top' },
  columns: { flexDirection: 'row', justifyContent: 'space-between' },
  column: { width: '48%' },
  hint: { color: '#79857D', fontSize: 10, lineHeight: 15, marginBottom: 17 },
  emptyPigNotice: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 12, padding: 12, marginBottom: 15 },
  registerLink: { color: '#246B4A', fontSize: 10, fontWeight: '700', marginTop: 1 },
  error: { color: '#A93D37', fontSize: 10, marginBottom: 10 },
  submitButton: { minHeight: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#246B4A', marginTop: 4 },
  submitText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  storageNote: { color: '#929B94', fontSize: 9, textAlign: 'center', marginTop: 10 },
});
