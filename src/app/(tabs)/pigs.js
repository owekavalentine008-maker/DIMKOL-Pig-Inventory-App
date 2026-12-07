import { useCallback, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AccessNotice from '../../components/AccessNotice';
import { getPigs } from '../../lib/database';
import { useSession } from '../../lib/SessionContext';
import { canCreatePig, canViewModule } from '../../lib/permissions';

const palette = { green: '#246B4A', dark: '#1C2A22', muted: '#79857D', line: '#E8ECE6', white: '#FFFFFF' };

function PigCard({ pig }) {
  const initial = pig.name ? pig.name.slice(0, 1).toUpperCase() : pig.tag_id.slice(0, 1).toUpperCase();
  return (
    <Link href={`/pig/${pig.id}`} asChild>
      <Pressable style={styles.pigCard}>
        <View style={styles.pigAvatar}><Text style={styles.pigInitial}>{initial}</Text></View>
        <View style={styles.pigMain}>
          <View style={styles.pigHeading}>
            <Text numberOfLines={1} style={styles.pigName}>{pig.name || `Tag ${pig.tag_id}`}</Text>
            <View style={[styles.sexPill, pig.sex === 'Boar' || pig.sex === 'Barrow' ? styles.malePill : styles.femalePill]}>
              <Text style={[styles.sexText, pig.sex === 'Boar' || pig.sex === 'Barrow' ? styles.maleText : styles.femaleText]}>{pig.sex}</Text>
            </View>
          </View>
          <Text style={styles.pigDetails}>{pig.tag_id}  ·  {pig.breed}</Text>
          <Text style={styles.pigMeta}>{pig.pen ? `${pig.pen}  ·  ` : ''}{pig.weight_kg ? `${pig.weight_kg} kg` : 'Weight not recorded'}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </Pressable>
    </Link>
  );
}

export default function PigsScreen() {
  const { role, scopeData, token, farmId } = useSession();
  const [search, setSearch] = useState('');
  const [pigs, setPigs] = useState([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [error, setError] = useState('');

  const loadPigs = useCallback(() => {
    let active = true;
    getPigs(search, includeArchived, { role, scopeData, token, farmId })
      .then((records) => {
        if (active) {
          setPigs(records);
          setError('');
        }
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || 'Could not load pig records.');
      });
    return () => { active = false; };
  }, [includeArchived, role, scopeData, token, farmId, search]);

  useFocusEffect(loadPigs);

  if (!canViewModule(role, 'inventory')) return <AccessNotice title="Inventory access is restricted" />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>HERD MANAGEMENT</Text>
          <Text style={styles.title}>Pig inventory</Text>
        </View>
        {canCreatePig(role) ? (
          <Link href="/pig/new" asChild>
            <Pressable style={styles.addButton}><Text style={styles.addButtonText}>＋ Add pig</Text></Pressable>
          </Link>
        ) : null}
      </View>
      <Text style={styles.subtitle}>Keep each animal&apos;s details and status up to date.</Text>

      <View style={styles.searchBox}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search tag, name, breed or pen"
          placeholderTextColor="#9AA49D"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {search ? <Pressable onPress={() => setSearch('')}><Text style={styles.clearSearch}>×</Text></Pressable> : null}
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.countText}>{pigs.length} {pigs.length === 1 ? 'pig' : 'pigs'}</Text>
        <Pressable onPress={() => setIncludeArchived((current) => !current)} style={styles.filterButton}>
          <Text style={styles.filterText}>{includeArchived ? 'Active only' : 'Show all status'}</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {pigs.length ? pigs.map((pig) => <PigCard key={pig.id} pig={pig} />) : (
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}><Text style={styles.emptyPig}>♧</Text></View>
          <Text style={styles.emptyTitle}>{search ? 'No matching pigs' : 'Your inventory is empty'}</Text>
          <Text style={styles.emptyDescription}>{search ? 'Try another tag, breed or pen name.' : 'Register your first pig to start building your herd records.'}</Text>
          {!search && canCreatePig(role) ? <Link href="/pig/new" style={styles.emptyLink}>Register a pig  →</Link> : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2' },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 28, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { color: palette.green, fontSize: 10, fontWeight: '700', letterSpacing: 1.3 },
  title: { color: palette.dark, fontSize: 25, fontWeight: '700', marginTop: 5 },
  subtitle: { color: palette.muted, fontSize: 12, marginTop: 7, marginBottom: 20 },
  addButton: { backgroundColor: palette.green, paddingHorizontal: 13, paddingVertical: 10, borderRadius: 12 },
  addButtonText: { color: palette.white, fontSize: 12, fontWeight: '700' },
  searchBox: { minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, borderWidth: 1, borderColor: palette.line, borderRadius: 13, backgroundColor: palette.white },
  searchIcon: { color: palette.muted, fontSize: 22, marginRight: 8 },
  searchInput: { flex: 1, color: palette.dark, fontSize: 12, paddingVertical: 10 },
  clearSearch: { color: palette.muted, fontSize: 21, paddingHorizontal: 3 },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 11 },
  countText: { color: palette.dark, fontWeight: '700', fontSize: 13 },
  filterButton: { paddingHorizontal: 10, paddingVertical: 7, backgroundColor: '#EAF0EA', borderRadius: 9 },
  filterText: { color: palette.green, fontSize: 10, fontWeight: '600' },
  pigCard: { flexDirection: 'row', alignItems: 'center', padding: 13, backgroundColor: palette.white, borderColor: palette.line, borderWidth: 1, borderRadius: 15, marginBottom: 9 },
  pigAvatar: { width: 43, height: 43, borderRadius: 14, backgroundColor: '#EAF1E9', alignItems: 'center', justifyContent: 'center' },
  pigInitial: { color: palette.green, fontWeight: '700', fontSize: 16 },
  pigMain: { flex: 1, marginLeft: 11 },
  pigHeading: { flexDirection: 'row', alignItems: 'center' },
  pigName: { flexShrink: 1, color: palette.dark, fontSize: 13, fontWeight: '700', marginRight: 7 },
  sexPill: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7 },
  femalePill: { backgroundColor: '#F8ECE8' },
  malePill: { backgroundColor: '#EAF0F6' },
  sexText: { fontSize: 9, fontWeight: '700' },
  femaleText: { color: '#A75F50' },
  maleText: { color: '#557493' },
  pigDetails: { color: '#65736A', fontSize: 10, marginTop: 5 },
  pigMeta: { color: '#929B94', fontSize: 9, marginTop: 4 },
  chevron: { color: '#A0AAA2', fontSize: 25, paddingLeft: 8 },
  emptyState: { alignItems: 'center', backgroundColor: palette.white, borderRadius: 17, padding: 25, marginTop: 10, borderColor: palette.line, borderWidth: 1 },
  emptyIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: '#EAF1E9', alignItems: 'center', justifyContent: 'center' },
  emptyPig: { color: palette.green, fontSize: 28 },
  emptyTitle: { color: palette.dark, fontSize: 15, fontWeight: '700', marginTop: 15 },
  emptyDescription: { maxWidth: 250, color: palette.muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 7 },
  emptyLink: { color: palette.green, fontSize: 12, fontWeight: '700', marginTop: 14 },
  errorText: { color: '#A93D37', fontSize: 12, marginBottom: 10 },
});
