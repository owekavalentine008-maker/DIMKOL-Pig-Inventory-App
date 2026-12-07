import { useCallback, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AccessNotice from '../../components/AccessNotice';
import { getHealthRecords, getHealthStats } from '../../lib/database';
import { useSession } from '../../lib/SessionContext';
import { canViewModule, getHealthRecordTypes } from '../../lib/permissions';

const typeLabels = {
  vaccination: 'Vaccination',
  medication: 'Medication',
  illness: 'Illness',
  vet_visit: 'Vet visit',
  observation: 'Observation',
};

function HealthCard({ record }) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const dueLimit = new Date(`${today}T00:00:00.000Z`);
  dueLimit.setUTCDate(dueLimit.getUTCDate() + 7);
  const dueSoon = record.due_on && record.due_on >= today && record.due_on <= dueLimit.toISOString().slice(0, 10);
  const overdue = record.due_on && record.due_on < today;
  return (
    <View style={styles.recordCard}>
      <View style={[styles.typeIcon, record.record_type === 'illness' && styles.illnessIcon]}>
        <Text style={[styles.typeGlyph, record.record_type === 'illness' && styles.illnessGlyph]}>
          {record.record_type === 'vaccination' ? '＋' : record.record_type === 'vet_visit' ? '✚' : '•'}
        </Text>
      </View>
      <View style={styles.recordContent}>
        <View style={styles.recordTopline}>
          <Text style={styles.recordTitle} numberOfLines={1}>{record.title}</Text>
          {dueSoon ? <Text style={styles.dueBadge}>DUE SOON</Text> : null}
          {overdue ? <Text style={styles.overdueBadge}>OVERDUE</Text> : null}
        </View>
        <Text style={styles.recordPig}>{record.pig_name || record.tag_id} · {typeLabels[record.record_type]}</Text>
        <Text style={styles.recordMeta}>
          {record.recorded_on}{record.provider ? `  ·  ${record.provider}` : ''}
        </Text>
        {record.due_on ? <Text style={styles.nextDue}>Next due {record.due_on}</Text> : null}
      </View>
    </View>
  );
}

export default function HealthScreen() {
  const { role, scopeData } = useSession();
  const [records, setRecords] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const access = { role, scopeData };
      Promise.all([getHealthRecords(access), getHealthStats(access)])
        .then(([healthRecords, healthStats]) => {
          if (active) {
            setRecords(healthRecords);
            setStats(healthStats);
            setError('');
          }
        })
        .catch((loadError) => {
          if (active) setError(loadError.message || 'Could not load health records.');
        });
      return () => { active = false; };
    }, [role, scopeData])
  );

  if (!canViewModule(role, 'health')) return <AccessNotice title="Health records are restricted" />;
  const canAddHealthRecord = getHealthRecordTypes(role).length > 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.headingCopy}>
          <Text style={styles.eyebrow}>HERD CARE</Text>
          <Text style={styles.title}>Health records</Text>
        </View>
        {canAddHealthRecord ? (
          <Link href="/health/new" asChild>
            <Pressable style={styles.addButton}><Text style={styles.addText}>＋ Record</Text></Pressable>
          </Link>
        ) : null}
      </View>
      <Text style={styles.subtitle}>Track treatments, vaccinations and upcoming care.</Text>

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{stats?.due_soon ?? '—'}</Text>
          <Text style={styles.summaryLabel}>Due in 7 days</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{stats?.illnesses ?? '—'}</Text>
          <Text style={styles.summaryLabel}>Illness records</Text>
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{stats?.total ?? '—'}</Text>
          <Text style={styles.summaryLabel}>Total records</Text>
        </View>
      </View>

      <View style={styles.listHeading}>
        <Text style={styles.sectionTitle}>Recent activity</Text>
        <Text style={styles.recordCount}>{records.length} {records.length === 1 ? 'RECORD' : 'RECORDS'}</Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {records.length ? records.map((record) => <HealthCard key={record.id} record={record} />) : (
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}><Text style={styles.emptyGlyph}>＋</Text></View>
          <Text style={styles.emptyTitle}>No health records yet</Text>
          <Text style={styles.emptyText}>Add a vaccination, treatment or vet visit to start the care history.</Text>
          {canAddHealthRecord ? <Link href="/health/new" style={styles.emptyAction}>Add a health record  →</Link> : null}
        </View>
      )}
      <Text style={styles.storageNote}>Records are stored locally on this device.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2' },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 30, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headingCopy: { flex: 1 },
  eyebrow: { color: '#246B4A', fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#1C2A22', fontSize: 24, fontWeight: '700', marginTop: 5 },
  subtitle: { color: '#79857D', fontSize: 11, marginTop: 7, marginBottom: 18 },
  addButton: { backgroundColor: '#246B4A', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 11 },
  addText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 24 },
  summaryCard: { width: '31.5%', minHeight: 78, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 13, padding: 11 },
  summaryValue: { color: '#1C2A22', fontSize: 19, fontWeight: '700' },
  summaryLabel: { color: '#79857D', fontSize: 9, lineHeight: 13, marginTop: 5 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 },
  sectionTitle: { color: '#1C2A22', fontSize: 15, fontWeight: '700' },
  recordCount: { color: '#8A958D', fontSize: 8, fontWeight: '700', letterSpacing: 0.6 },
  recordCard: { flexDirection: 'row', alignItems: 'flex-start', padding: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 14, marginBottom: 9 },
  typeIcon: { width: 35, height: 35, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF1E9' },
  typeGlyph: { color: '#246B4A', fontSize: 18, fontWeight: '700' },
  illnessIcon: { backgroundColor: '#F8ECE8' },
  illnessGlyph: { color: '#A75F50' },
  recordContent: { flex: 1, marginLeft: 10 },
  recordTopline: { flexDirection: 'row', alignItems: 'center' },
  recordTitle: { flex: 1, color: '#25352B', fontSize: 11, fontWeight: '700' },
  dueBadge: { color: '#8A6925', backgroundColor: '#F7F0DF', fontSize: 7, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6, marginLeft: 5 },
  overdueBadge: { color: '#A3493F', backgroundColor: '#F8ECE8', fontSize: 7, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6, marginLeft: 5 },
  recordPig: { color: '#617067', fontSize: 9, marginTop: 4 },
  recordMeta: { color: '#929B94', fontSize: 8, marginTop: 4 },
  nextDue: { color: '#54765D', fontSize: 8, fontWeight: '600', marginTop: 5 },
  emptyState: { alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 16, padding: 24 },
  emptyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#EAF1E9', alignItems: 'center', justifyContent: 'center' },
  emptyGlyph: { color: '#246B4A', fontSize: 23 },
  emptyTitle: { color: '#1C2A22', fontSize: 14, fontWeight: '700', marginTop: 13 },
  emptyText: { color: '#79857D', fontSize: 10, lineHeight: 15, textAlign: 'center', maxWidth: 255, marginTop: 6 },
  emptyAction: { color: '#246B4A', fontSize: 11, fontWeight: '700', marginTop: 13 },
  error: { color: '#A93D37', fontSize: 11, marginBottom: 10 },
  storageNote: { color: '#929B94', textAlign: 'center', fontSize: 9, marginTop: 14 },
});
