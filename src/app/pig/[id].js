import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AccessNotice from '../../components/AccessNotice';
import PigForm from '../../components/PigForm';
import { getPig, savePig, updatePigStatus } from '../../lib/database';
import { useSession } from '../../lib/SessionContext';
import { canChangePigStatus, canEditPig, canViewModule } from '../../lib/permissions';

function Detail({ label, value }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || 'Not recorded'}</Text>
    </View>
  );
}

export default function PigDetailsScreen() {
  const { id } = useLocalSearchParams();
  const { role, scopeData, token, farmId } = useSession();
  const access = { role, scopeData, token, farmId };
  const [pig, setPig] = useState(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showDeathForm, setShowDeathForm] = useState(false);
  const [deathCause, setDeathCause] = useState('');
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getPig(id, { role, scopeData, token, farmId })
        .then((record) => {
          if (active) {
            setPig(record);
            setError(record ? '' : 'This pig record could not be found.');
          }
        })
        .catch((loadError) => {
          if (active) setError(loadError.message || 'Could not load pig record.');
        });
      return () => { active = false; };
    }, [id, role, scopeData, token, farmId])
  );

  async function handleSave(updatedPig) {
    setSaving(true);
    try {
      await savePig(updatedPig, access);
      const record = await getPig(id, access);
      setPig(record);
      setEditing(false);
    } catch (saveError) {
      Alert.alert('Could not update pig', saveError.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function saveDeathRecord(cause = '') {
    try {
      await updatePigStatus(id, 'deceased', cause, access);
      setPig(await getPig(id, access));
      setShowDeathForm(false);
      setDeathCause('');
    } catch (statusError) {
      Alert.alert('Could not update status', statusError.message || 'Please try again.');
    }
  }

  function changeStatus(status, label) {
    Alert.alert(
      `${label} pig?`,
      status === 'deceased'
        ? 'This will mark the pig deceased. You can record a cause if known.'
        : 'This removes the pig from the active inventory. You can still view archived records.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: status === 'deceased' ? 'destructive' : 'default',
          onPress: () => {
            if (status === 'deceased') {
              setShowDeathForm(true);
            } else {
              updatePigStatus(id, status, '', access)
                .then(() => getPig(id, access))
                .then(setPig)
                .catch((statusError) => Alert.alert('Could not update status', statusError.message || 'Please try again.'));
            }
          },
        },
      ]
    );
  }

  if ((!role && Platform.OS !== 'web') || !canViewModule(role, 'inventory')) {
    return <AccessNotice title="Inventory access is restricted" />;
  }

  if (editing && pig) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>TAG {pig.tag_id}</Text>
            <Text style={styles.title}>Edit pig details</Text>
          </View>
          <Pressable onPress={() => setEditing(false)} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable>
        </View>
        <PigForm initialPig={pig} onSubmit={handleSave} saving={saving} role={role} scopeData={scopeData} syncToServer={Boolean(token && farmId)} />
      </View>
    );
  }

  if (!pig) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title}>Pig details</Text>
          <Pressable onPress={() => router.back()} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable>
        </View>
        <Text style={styles.loadError}>{error || 'Loading pig record...'}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>PIG RECORD · {pig.tag_id}</Text>
          <Text style={styles.title}>{pig.name || pig.tag_id}</Text>
        </View>
        <Pressable onPress={() => router.back()} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable>
      </View>

      <View style={styles.statusBanner}>
        <View style={[styles.statusDot, pig.status !== 'active' && styles.statusDotMuted]} />
        <Text style={styles.statusText}>{pig.status === 'active' ? 'Active in herd' : pig.status === 'deceased' ? 'Deceased' : 'Archived'}</Text>
        <Text style={styles.breed}>{pig.breed}</Text>
      </View>
      <View style={styles.detailsCard}>
        <Detail label="Sex" value={pig.sex} />
        <Detail label="Date of birth" value={pig.date_of_birth} />
        <Detail label="Current weight" value={pig.weight_kg ? `${pig.weight_kg} kg` : ''} />
        <Detail label="Source" value={pig.source} />
        <Detail label="Pen / location" value={pig.pen} />
        {pig.death_cause ? <Detail label="Cause of death" value={pig.death_cause} /> : null}
      </View>
      {canEditPig(role) ? (
        <Pressable onPress={() => setEditing(true)} style={styles.primaryButton}><Text style={styles.primaryText}>Edit details</Text></Pressable>
      ) : null}
      {pig.status === 'active' && (canChangePigStatus(role, 'archived') || canChangePigStatus(role, 'deceased')) ? (
        <View style={styles.statusActions}>
          {canChangePigStatus(role, 'archived') ? (
            <Pressable onPress={() => changeStatus('archived', 'Archive')} style={styles.secondaryButton}><Text style={styles.secondaryText}>Archive record</Text></Pressable>
          ) : null}
          {canChangePigStatus(role, 'deceased') ? (
            <Pressable onPress={() => changeStatus('deceased', 'Mark as deceased')} style={styles.deceasedButton}><Text style={styles.deceasedText}>Record death</Text></Pressable>
          ) : null}
        </View>
      ) : null}
      {showDeathForm ? (
        <View style={styles.deathForm}>
          <Text style={styles.deathFormTitle}>Record cause of death</Text>
          <TextInput value={deathCause} onChangeText={setDeathCause} placeholder="Cause, if known (optional)" placeholderTextColor="#9AA49D" style={styles.deathInput} />
          <View style={styles.deathActions}>
            <Pressable onPress={() => saveDeathRecord('')} style={styles.deathSkip}><Text style={styles.deathSkipText}>Skip cause</Text></Pressable>
            <Pressable onPress={() => saveDeathRecord(deathCause)} style={styles.deathSave}><Text style={styles.deathSaveText}>Save death record</Text></Pressable>
          </View>
        </View>
      ) : null}
      {pig.status !== 'active' && canChangePigStatus(role, 'active') ? (
        <Pressable onPress={() => updatePigStatus(id, 'active', '', access).then(() => getPig(id, access)).then(setPig).catch((statusError) => Alert.alert('Could not restore pig', statusError.message || 'Please try again.'))} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Restore to active herd</Text>
        </Pressable>
      ) : null}
      <Text style={styles.footerNote}>{token && farmId ? 'Pig data syncs with your shared farm inventory.' : 'Pig data is stored locally on this device.'}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2', paddingTop: 17 },
  content: { paddingHorizontal: 20, paddingBottom: 34, maxWidth: 680, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: '#E8ECE6' },
  headerText: { flex: 1 },
  eyebrow: { color: '#246B4A', fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#1C2A22', fontSize: 22, fontWeight: '700', marginTop: 4 },
  close: { width: 35, height: 35, borderRadius: 12, backgroundColor: '#E9EEE8', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#516057', fontSize: 24, lineHeight: 26 },
  loadError: { color: '#A93D37', padding: 20, fontSize: 12 },
  statusBanner: { flexDirection: 'row', alignItems: 'center', marginTop: 19, padding: 13, borderRadius: 13, backgroundColor: '#EAF1E9' },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#246B4A', marginRight: 8 },
  statusDotMuted: { backgroundColor: '#9AA49D' },
  statusText: { color: '#246B4A', fontSize: 11, fontWeight: '700' },
  breed: { color: '#79857D', fontSize: 11, marginLeft: 'auto' },
  detailsCard: { backgroundColor: '#FFFFFF', borderColor: '#E8ECE6', borderWidth: 1, borderRadius: 15, marginTop: 14, paddingHorizontal: 15 },
  detail: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 14, borderBottomColor: '#EEF0EC', borderBottomWidth: 1 },
  detailLabel: { color: '#79857D', fontSize: 11 },
  detailValue: { color: '#1C2A22', fontSize: 11, fontWeight: '600', maxWidth: '60%', textAlign: 'right' },
  primaryButton: { height: 47, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#246B4A', marginTop: 18 },
  primaryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  statusActions: { flexDirection: 'row', marginTop: 10 },
  secondaryButton: { minHeight: 43, flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderColor: '#E1E7E0', borderWidth: 1, borderRadius: 11, marginRight: 7 },
  secondaryText: { color: '#526057', fontSize: 11, fontWeight: '600' },
  deceasedButton: { minHeight: 43, flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8ECE8', borderRadius: 11, marginLeft: 7 },
  deceasedText: { color: '#A75F50', fontSize: 11, fontWeight: '600' },
  deathForm: { marginTop: 12, padding: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 13 },
  deathFormTitle: { color: '#1C2A22', fontSize: 12, fontWeight: '700', marginBottom: 9 },
  deathInput: { minHeight: 42, borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 10, paddingHorizontal: 11, color: '#1C2A22', fontSize: 11 },
  deathActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 },
  deathSkip: { paddingHorizontal: 11, paddingVertical: 9 },
  deathSkipText: { color: '#6E7B72', fontSize: 10, fontWeight: '600' },
  deathSave: { paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#246B4A', borderRadius: 9 },
  deathSaveText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  footerNote: { color: '#929B94', textAlign: 'center', fontSize: 10, marginTop: 18 },
});
