import { useState } from 'react';
import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import AccessNotice from '../../components/AccessNotice';
import PigForm from '../../components/PigForm';
import { savePig } from '../../lib/database';
import { useSession } from '../../lib/SessionContext';
import { canCreatePig } from '../../lib/permissions';

export default function NewPigScreen() {
  const { role, scopeData, token, farmId } = useSession();
  const access = { role, scopeData, token, farmId };
  const [saving, setSaving] = useState(false);

  async function handleSubmit(pig) {
    setSaving(true);
    try {
      await savePig(pig, access);
      router.replace('/(tabs)/pigs');
    } catch (error) {
      Alert.alert('Could not save pig', error.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (!canCreatePig(role)) {
    return <AccessNotice title="Pig registration is restricted" />;
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>HERD MANAGEMENT</Text>
          <Text style={styles.title}>Register a pig</Text>
        </View>
        <Pressable onPress={() => router.back()} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable>
      </View>
      <PigForm onSubmit={handleSubmit} saving={saving} role={role} scopeData={scopeData} syncToServer={Boolean(token && farmId)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2', paddingTop: 17 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: '#E8ECE6' },
  headerText: { flex: 1 },
  eyebrow: { color: '#246B4A', fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#1C2A22', fontSize: 22, fontWeight: '700', marginTop: 4 },
  close: { width: 35, height: 35, borderRadius: 12, backgroundColor: '#E9EEE8', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#516057', fontSize: 24, lineHeight: 26 },
});
