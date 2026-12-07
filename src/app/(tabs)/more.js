import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSession } from '../../lib/SessionContext';
import { canViewModule } from '../../lib/permissions';

const groups = [
  {
    title: 'Farm operations',
    items: [
      { icon: '+', name: 'Health & medical', summary: 'Vaccinations, treatments and vet visits', module: 'health', href: '/(tabs)/health', status: 'READY' },
      { icon: '♡', name: 'Breeding', summary: 'Mating, pregnancy and farrowing records', module: 'breeding' },
      { icon: '◒', name: 'Feed & supplies', summary: 'Stock, feeding schedules and usage', module: 'feed' },
      { icon: '↗', name: 'Growth tracking', summary: 'Weights, ADG and target alerts', module: 'growth' },
      { icon: '⌂', name: 'Pens & facilities', summary: 'Barns, locations and pig transfers', module: 'inventory' },
    ],
  },
  {
    title: 'Business & insights',
    items: [
      { icon: '$', name: 'Finances', summary: 'Expenses, sales and profit reports', module: 'finances' },
      { icon: '↗', name: 'Customers & sales', summary: 'Buyers, transactions and receipts', module: 'sales' },
      { icon: '▤', name: 'Reports', summary: 'Herd, health and performance summaries', module: 'reports' },
    ],
  },
];

export default function MoreScreen() {
  const { role } = useSession();
  const availableGroups = groups
    .map((group) => ({ ...group, items: group.items.filter((item) => canViewModule(role, item.module)) }))
    .filter((group) => group.items.length > 0);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>DIMKOL PIG INVENTORY</Text>
      <Text style={styles.title}>More tools</Text>
      <Text style={styles.subtitle}>Manage your farm account and explore the modules planned for your herd.</Text>

      <Link href="/account" asChild>
        <Pressable style={styles.accountCard}>
          <View style={styles.accountIcon}><Text style={styles.accountGlyph}>D</Text></View>
          <View style={styles.accountCopy}>
            <Text style={styles.accountTitle}>Account & team access</Text>
            <Text style={styles.accountSubtitle}>Sign in to your XAMPP farm account</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      </Link>

      {availableGroups.map((group) => (
        <View key={group.title} style={styles.group}>
          <Text style={styles.groupTitle}>{group.title}</Text>
          {group.items.map((item) => (
            <ModuleItem key={item.name} item={item} />
          ))}
        </View>
      ))}
      {!availableGroups.length ? (
        <Text style={styles.disclaimer}>No farm modules are assigned to your current role.</Text>
      ) : null}
      {availableGroups.some((group) => group.items.some((item) => item.status !== 'READY')) ? (
        <Text style={styles.disclaimer}>Some modules shown for your role are planned and are not available yet.</Text>
      ) : null}
    </ScrollView>
  );
}

function ModuleItem({ item }) {
  const contents = (
    <>
      <View style={[styles.moduleIcon, item.href && styles.readyIcon]}><Text style={styles.moduleGlyph}>{item.icon}</Text></View>
      <View style={styles.moduleCopy}>
        <Text style={styles.moduleName}>{item.name}</Text>
        <Text style={styles.moduleSummary}>{item.summary}</Text>
      </View>
      {item.href
        ? <Text style={styles.readyText}>{item.status}</Text>
        : <View style={styles.soonBadge}><Text style={styles.soonText}>PLANNED</Text></View>}
    </>
  );
  if (item.href) {
    return <Link href={item.href} asChild><Pressable style={styles.moduleCard}>{contents}</Pressable></Link>;
  }
  return <View style={styles.moduleCard}>{contents}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2' },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 30, maxWidth: 720, width: '100%', alignSelf: 'center' },
  eyebrow: { color: '#246B4A', fontSize: 10, fontWeight: '700', letterSpacing: 1.3 },
  title: { color: '#1C2A22', fontSize: 25, fontWeight: '700', marginTop: 5 },
  subtitle: { color: '#79857D', fontSize: 12, lineHeight: 18, marginTop: 7, marginBottom: 19 },
  accountCard: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: '#246B4A', borderRadius: 16, marginBottom: 25 },
  accountIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FFFFFF24', alignItems: 'center', justifyContent: 'center' },
  accountGlyph: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  accountCopy: { flex: 1, marginLeft: 12 },
  accountTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  accountSubtitle: { color: '#D5E7DA', fontSize: 10, marginTop: 4 },
  chevron: { color: '#FFFFFF', fontSize: 25, marginHorizontal: 5 },
  group: { marginBottom: 21 },
  groupTitle: { color: '#1C2A22', fontSize: 15, fontWeight: '700', marginBottom: 10 },
  moduleCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 14, padding: 11, marginBottom: 8 },
  moduleIcon: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#EEF2EA', alignItems: 'center', justifyContent: 'center' },
  readyIcon: { backgroundColor: '#E1EFE3' },
  moduleGlyph: { color: '#246B4A', fontSize: 16, fontWeight: '700' },
  moduleCopy: { flex: 1, marginLeft: 10, marginRight: 7 },
  moduleName: { color: '#25352B', fontSize: 11, fontWeight: '700' },
  moduleSummary: { color: '#79857D', fontSize: 9, marginTop: 3 },
  soonBadge: { backgroundColor: '#F2F3EF', paddingHorizontal: 7, paddingVertical: 5, borderRadius: 7 },
  soonText: { color: '#879188', fontSize: 7, fontWeight: '700', letterSpacing: 0.4 },
  readyText: { color: '#36704E', fontSize: 8, fontWeight: '700' },
  disclaimer: { color: '#89938B', fontSize: 10, lineHeight: 15, textAlign: 'center', marginBottom: 10 },
});
