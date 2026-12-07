import { useCallback, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { checkApiHealth, getTeam } from '../../lib/api';
import AccessNotice from '../../components/AccessNotice';
import { getDashboardStats, getFarm, getHealthStats } from '../../lib/database';
import { useSession } from '../../lib/SessionContext';
import { canCreatePig, canManageModule, canViewModule, getHealthRecordTypes } from '../../lib/permissions';
import { getDashboardProfile } from '../../lib/dashboardProfiles';

const palette = {
  green: '#246B4A',
  dark: '#1C2A22',
  muted: '#79857D',
  line: '#E8ECE6',
  card: '#FFFFFF',
  background: '#F6F7F2',
};

function StatCard({ label, value, note, color }) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statDot, { backgroundColor: color }]} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statNote}>{note}</Text>
    </View>
  );
}

function FeatureCard({ title, description, status }) {
  return (
    <View style={styles.featureCard}>
      <View style={styles.featureCopy}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDescription}>{description}</Text>
      </View>
      <Text style={[styles.featureStatus, status === 'PLANNED' && styles.plannedStatus]}>{status}</Text>
    </View>
  );
}

export default function OverviewScreen() {
  const { role, scopeData, session, activeFarm, token, farmId } = useSession();
  const [farm, setFarm] = useState(null);
  const [stats, setStats] = useState(null);
  const [healthStats, setHealthStats] = useState(null);
  const [teamStats, setTeamStats] = useState(null);
  const [apiState, setApiState] = useState({ configured: false, connected: false });
  const [error, setError] = useState('');
  const [teamError, setTeamError] = useState('');

  const profile = getDashboardProfile(role);
  const canViewInventory = canViewModule(role, 'inventory');
  const canViewHealth = canViewModule(role, 'health');
  const canReviewTeam = canManageModule(role, 'team');
  const canAddPig = canCreatePig(role);
  const canAddHealthRecord = getHealthRecordTypes(role).length > 0;
  const quickActionCount = [canAddPig, canViewInventory, canAddHealthRecord, canReviewTeam && farmId].filter(Boolean).length;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const access = { role, scopeData, token, farmId };
      const farmRequest = !activeFarm && role === 'auditor' ? getFarm() : Promise.resolve(null);
      const inventoryRequest = canViewInventory ? getDashboardStats(access) : Promise.resolve(null);
      const healthRequest = canViewHealth ? getHealthStats(access) : Promise.resolve(null);

      Promise.all([farmRequest, inventoryRequest, healthRequest])
        .then(([farmInfo, totals, healthTotals]) => {
          if (active) {
            if (farmInfo) setFarm(farmInfo);
            setStats(totals);
            setHealthStats(healthTotals);
            setError('');
          }
        })
        .catch((loadError) => {
          if (active) setError(loadError.message || 'Could not load farm data.');
        });

      if (canReviewTeam && token && farmId) {
        setTeamStats(null);
        getTeam(token, farmId)
          .then((team) => {
            if (active) {
              setTeamStats({
                members: team.members.length,
                requests: team.role_requests.length,
              });
              setTeamError('');
            }
          })
          .catch((loadError) => {
            if (active) setTeamError(loadError.message || 'Could not load team information.');
          });
      } else {
        setTeamStats(null);
        setTeamError('');
      }

      checkApiHealth()
        .then((health) => { if (active) setApiState(health); })
        .catch(() => { if (active) setApiState({ configured: true, connected: false }); });
      return () => { active = false; };
    }, [role, scopeData, token, farmId, activeFarm, canReviewTeam, canViewHealth, canViewInventory])
  );

  if (!activeFarm && role !== 'auditor' && role !== 'super_admin') {
    return <AccessNotice title="No farm is assigned to this account" />;
  }

  function featureStatus(requirement) {
    if (requirement === 'inventory') return canViewInventory ? 'PARTIAL' : 'NO ACCESS';
    if (requirement === 'health') return canViewHealth ? 'PARTIAL' : 'NO ACCESS';
    if (requirement === 'team') return canReviewTeam && farmId ? 'PARTIAL' : 'NO ACCESS';
    if (requirement === 'actions') return quickActionCount ? 'READY' : 'PLANNED';
    if (requirement === 'api') {
      if (!apiState.configured) return 'SETUP REQUIRED';
      return apiState.connected ? 'PARTIAL' : 'OFFLINE';
    }
    return 'PLANNED';
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.eyebrow}>{profile.title.toUpperCase()}</Text>
          <Text style={styles.greeting}>Good day, {session?.user?.display_name || 'farmer'}</Text>
        </View>
        <Link href="/account" asChild>
          <Pressable accessibilityLabel="Open account" style={styles.avatar}><Text style={styles.avatarText}>D</Text></Pressable>
        </Link>
      </View>

      <View style={[
        styles.profileCard,
        role === 'owner' && styles.ownerProfileCard,
        role === 'manager' && styles.managerProfileCard,
      ]}>
        <Text style={styles.profileTitle}>{profile.title}</Text>
        <Text style={styles.profilePurpose}>{profile.purpose}</Text>
      </View>

      <View style={[
        styles.roleFocusCard,
        role === 'owner' && styles.ownerFocusCard,
        role === 'manager' && styles.managerFocusCard,
      ]}>
        <Text style={styles.roleFocusEyebrow}>
          {role === 'owner' ? 'OWNER FOCUS' : role === 'manager' ? 'MANAGER FOCUS' : 'ROLE FOCUS'}
        </Text>
        <Text style={styles.roleFocusTitle}>
          {role === 'owner' ? 'Business performance' : role === 'manager' ? "Today's operations" : 'Priority panels'}
        </Text>
        <Text style={styles.roleFocusDescription}>{profile.purpose}</Text>
        {profile.features.slice(0, 3).map(([title, description, requirement]) => (
          <FeatureCard key={title} title={title} description={description} status={featureStatus(requirement)} />
        ))}
      </View>

      <View style={styles.farmCard}>
        <View style={styles.farmIcon}><Text style={styles.farmEmoji}>⌂</Text></View>
        <View style={styles.farmText}>
          <Text style={styles.farmCaption}>{role === 'super_admin' ? 'PLATFORM SCOPE' : activeFarm ? 'CURRENT FARM' : 'FARM RECORDS'}</Text>
          <Text style={styles.farmName}>{role === 'super_admin' ? 'All farms' : activeFarm?.name || farm?.name || 'Loading farm...'}</Text>
        </View>
        <View style={styles.offlinePill}>
          <View style={[styles.onlineDot, !apiState.connected && styles.offlineDot]} />
        <Text style={styles.offlineText}>
          {apiState.connected ? 'SERVER REACHABLE' : apiState.configured ? 'SERVER OFFLINE' : role === 'super_admin' ? 'API NOT SET' : 'LOCAL SQLITE'}
        </Text>
        </View>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      {canViewInventory ? (
        <>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>
              {role === 'owner' ? 'Farm-wide herd performance' : role === 'manager' ? 'Live operational inventory' : 'Herd overview'}
            </Text>
            <Text style={styles.today}>{role === 'owner' ? 'ALL FARM' : 'TODAY'}</Text>
          </View>
          <View style={styles.statsGrid}>
            <StatCard label="Active pigs" value={stats?.total ?? '—'} note="In your herd" color="#246B4A" />
            <StatCard label="Female" value={stats?.females ?? '—'} note="Sows & gilts" color="#C77868" />
            <StatCard label="Male" value={stats?.males ?? '—'} note="Boars & barrows" color="#6684A3" />
            <StatCard label="Avg. weight" value={stats?.average_weight ? `${stats.average_weight} kg` : '—'} note="Recorded weights" color="#D19A42" />
          </View>
        </>
      ) : null}

      {canViewHealth ? (
        <>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>{role === 'owner' ? 'Farm health overview' : role === 'manager' ? 'Health & due care' : 'Health snapshot'}</Text>
            <Text style={styles.today}>ON THIS DEVICE</Text>
          </View>
          <View style={styles.statsGrid}>
            <StatCard label="Health records" value={healthStats?.total ?? '—'} note="Recorded locally" color="#246B4A" />
            <StatCard label="Due soon" value={healthStats?.due_soon ?? '—'} note="Next 7 days" color="#D19A42" />
            <StatCard label="Illness records" value={healthStats?.illnesses ?? '—'} note="Recorded locally" color="#C77868" />
          </View>
        </>
      ) : null}

      {canReviewTeam && farmId ? (
        <>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Team overview</Text>
            <Text style={styles.today}>CURRENT FARM</Text>
          </View>
          {teamError ? <Text style={styles.errorText}>{teamError}</Text> : null}
          <View style={styles.statsGrid}>
            <StatCard label="Farm members" value={teamStats?.members ?? '—'} note="Approved access" color="#246B4A" />
            <StatCard label="Pending requests" value={teamStats?.requests ?? '—'} note="Awaiting review" color="#D19A42" />
          </View>
        </>
      ) : null}

      {canAddPig || canViewInventory || canAddHealthRecord ? (
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Quick actions for your role</Text>
        </View>
      ) : null}
      {canAddPig ? <Link href="/pig/new" asChild>
        <Pressable style={styles.actionCard}>
          <View style={styles.actionIcon}><Text style={styles.plus}>＋</Text></View>
          <View style={styles.actionBody}>
            <Text style={styles.actionTitle}>Register a pig</Text>
            <Text style={styles.actionDescription}>Add a new animal to your inventory</Text>
          </View>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      </Link> : null}
      {canViewInventory ? <Link href="/(tabs)/pigs" asChild>
        <Pressable style={styles.actionCard}>
          <View style={[styles.actionIcon, styles.actionIconMuted]}><Text style={styles.listIcon}>☷</Text></View>
          <View style={styles.actionBody}>
            <Text style={styles.actionTitle}>View pig inventory</Text>
            <Text style={styles.actionDescription}>Search, review and manage your herd</Text>
          </View>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      </Link> : null}
      {canAddHealthRecord ? <Link href="/health/new" asChild>
        <Pressable style={styles.actionCard}>
          <View style={[styles.actionIcon, styles.healthActionIcon]}><Text style={styles.healthIcon}>＋</Text></View>
          <View style={styles.actionBody}>
            <Text style={styles.actionTitle}>Log a health record</Text>
            <Text style={styles.actionDescription}>Record a vaccination, treatment or vet visit</Text>
          </View>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      </Link> : null}
      {canReviewTeam && farmId ? <Link href={{ pathname: '/team', params: { farmId: String(farmId) } }} asChild>
        <Pressable style={styles.actionCard}>
          <View style={[styles.actionIcon, styles.actionIconMuted]}><Text style={styles.listIcon}>♙</Text></View>
          <View style={styles.actionBody}>
            <Text style={styles.actionTitle}>Review team access</Text>
            <Text style={styles.actionDescription}>Manage role requests for this farm</Text>
          </View>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      </Link> : null}

      <View style={styles.noteCard}>
        <Text style={styles.noteTitle}>Dashboard sections for your role</Text>
        <Text style={styles.noteBody}>
          Sections marked partial use the currently available records or actions. Planned sections need their feature and data services built before they can show live information.
        </Text>
      </View>
      {canViewInventory ? (
        <View style={styles.noteCard}>
          <Text style={styles.noteTitle}>{session && activeFarm ? 'Shared farm inventory' : 'Local inventory'}</Text>
          <Text style={styles.noteBody}>
            {session && activeFarm
              ? 'Pig records use the selected farm’s shared inventory. Existing device-only pig records are not uploaded.'
              : 'Pig records are stored in SQLite on this device until you sign in to a farm.'}
          </Text>
        </View>
      ) : null}
      {profile.features.length ? (
        <View style={styles.featureList}>
          {profile.features.slice(3).map(([title, description, requirement]) => (
            <FeatureCard key={title} title={title} description={description} status={featureStatus(requirement)} />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 30, maxWidth: 720, width: '100%', alignSelf: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  eyebrow: { color: palette.green, fontWeight: '700', fontSize: 10, letterSpacing: 1.4 },
  greeting: { marginTop: 5, color: palette.dark, fontSize: 24, fontWeight: '700' },
  profileCard: { padding: 15, backgroundColor: '#EAF1E9', borderRadius: 16, marginBottom: 15 },
  ownerProfileCard: { borderLeftWidth: 4, borderLeftColor: '#246B4A' },
  managerProfileCard: { borderLeftWidth: 4, borderLeftColor: '#D19A42', backgroundColor: '#F7F1E4' },
  profileTitle: { color: palette.dark, fontSize: 15, fontWeight: '700' },
  profilePurpose: { color: palette.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  roleFocusCard: { borderRadius: 16, padding: 14, marginBottom: 18 },
  ownerFocusCard: { backgroundColor: '#E9F1EA' },
  managerFocusCard: { backgroundColor: '#F7F1E4' },
  roleFocusEyebrow: { color: palette.green, fontSize: 9, fontWeight: '700', letterSpacing: 1.1 },
  roleFocusTitle: { color: palette.dark, fontSize: 16, fontWeight: '700', marginTop: 5 },
  roleFocusDescription: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 4, marginBottom: 8 },
  avatar: { width: 42, height: 42, borderRadius: 15, backgroundColor: '#E5EEE7', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: palette.green, fontSize: 17, fontWeight: '700' },
  farmCard: { flexDirection: 'row', alignItems: 'center', padding: 15, backgroundColor: palette.green, borderRadius: 18, marginBottom: 28 },
  farmIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#FFFFFF24', alignItems: 'center', justifyContent: 'center' },
  farmEmoji: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  farmText: { flex: 1, marginLeft: 12 },
  farmCaption: { color: '#D5E7DA', fontSize: 9, fontWeight: '700', letterSpacing: 1.1 },
  farmName: { color: '#FFFFFF', marginTop: 3, fontSize: 16, fontWeight: '700' },
  offlinePill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 20, backgroundColor: '#FFFFFF20' },
  onlineDot: { width: 6, height: 6, backgroundColor: '#9CE2A8', borderRadius: 3, marginRight: 5 },
  offlineDot: { backgroundColor: '#F1C66E' },
  offlineText: { color: '#E8F3EB', fontSize: 8, fontWeight: '700' },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: palette.dark },
  today: { color: palette.muted, fontSize: 9, letterSpacing: 1, fontWeight: '700' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 27 },
  statCard: { width: '48%', minHeight: 128, padding: 14, marginBottom: 12, borderRadius: 16, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line },
  statDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 12 },
  statValue: { color: palette.dark, fontSize: 24, fontWeight: '700' },
  statLabel: { color: palette.dark, fontSize: 12, fontWeight: '600', marginTop: 4 },
  statNote: { color: palette.muted, fontSize: 10, marginTop: 3 },
  actionCard: { flexDirection: 'row', alignItems: 'center', padding: 13, borderRadius: 15, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, marginBottom: 10 },
  actionIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: '#E9F1EA' },
  actionIconMuted: { backgroundColor: '#F0F1EA' },
  healthActionIcon: { backgroundColor: '#F8ECE8' },
  plus: { color: palette.green, fontSize: 24, lineHeight: 28 },
  healthIcon: { color: '#A75F50', fontSize: 20 },
  listIcon: { color: '#75834B', fontSize: 22 },
  actionBody: { flex: 1, marginLeft: 12 },
  actionTitle: { color: palette.dark, fontSize: 13, fontWeight: '700' },
  actionDescription: { color: palette.muted, fontSize: 10, marginTop: 4 },
  arrow: { fontSize: 26, color: '#9BA79F', marginHorizontal: 6 },
  noteCard: { backgroundColor: '#EEF2EA', borderRadius: 14, padding: 14, marginTop: 8 },
  noteTitle: { color: '#344C3C', fontWeight: '700', fontSize: 12 },
  noteBody: { color: '#69776D', fontSize: 10, lineHeight: 16, marginTop: 5 },
  featureList: { marginTop: 14 },
  featureCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: 13, padding: 12, marginBottom: 8 },
  featureCopy: { flex: 1, marginRight: 8 },
  featureTitle: { color: palette.dark, fontSize: 11, fontWeight: '700' },
  featureDescription: { color: palette.muted, fontSize: 9, lineHeight: 14, marginTop: 4 },
  featureStatus: { color: '#557493', fontSize: 8, fontWeight: '700', letterSpacing: 0.3 },
  plannedStatus: { color: '#879188' },
  errorText: { color: '#A93D37', fontSize: 12, marginBottom: 10 },
});
