import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getSavedToken, getTeam, reviewRoleRequest } from '../lib/api';
import { useSession } from '../lib/SessionContext';

export default function TeamScreen() {
  const params = useLocalSearchParams();
  const { session } = useSession();
  const farmId = Array.isArray(params.farmId) ? params.farmId[0] : params.farmId;
  const farmRole = session?.farms?.find((farm) => String(farm.id) === String(farmId))?.role;
  const [team, setTeam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reviewingRequest, setReviewingRequest] = useState(null);
  const [assignedScopes, setAssignedScopes] = useState({});
  const [error, setError] = useState('');

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (!farmId) throw new Error('A farm must be selected to manage its team.');
      const token = await getSavedToken();
      if (!token) throw new Error('Sign in with a farm owner or administrator account to manage the team.');
      setTeam(await getTeam(token, farmId));
    } catch (loadError) {
      setTeam(null);
      setError(loadError.message || 'Could not load farm team.');
    } finally {
      setLoading(false);
    }
  }, [farmId]);

  useFocusEffect(useCallback(() => {
    loadTeam();
  }, [loadTeam]));

  async function reviewRequest(request, action) {
    setReviewingRequest(request.id);
    setError('');
    try {
      const token = await getSavedToken();
      if (!token) throw new Error('Your sign-in session has expired. Sign in again.');
      const assignedScope = (assignedScopes[request.id] || '').split(/[,;\n]/).map((value) => value.trim()).filter(Boolean);
      await reviewRoleRequest(token, farmId, request.id, action, assignedScope);
      await loadTeam();
    } catch (reviewError) {
      setError(reviewError.message || 'Could not review role request.');
    } finally {
      setReviewingRequest(null);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>FARM MANAGEMENT</Text>
          <Text style={styles.title}>Team & roles</Text>
        </View>
        <Pressable onPress={() => router.back()} accessibilityLabel="Close team management" style={styles.close}>
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {loading ? (
          <View style={styles.loading}><ActivityIndicator color="#246B4A" /><Text style={styles.loadingText}>Loading team...</Text></View>
        ) : error && !team ? (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
            <Pressable onPress={loadTeam} style={styles.secondaryButton}><Text style={styles.secondaryText}>Try again</Text></Pressable>
          </View>
        ) : (
          <>
            <View style={styles.introCard}>
              <Text style={styles.introTitle}>Review farm access requests</Text>
              <Text style={styles.introText}>The farm owner approves administrator requests. Farm administrators approve other roles. Assign pens or pig tags when approving scoped roles.</Text>
            </View>

            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

            <Text style={styles.sectionTitle}>Members ({team?.members?.length || 0})</Text>

            {team?.members?.map((member) => (
              <View key={member.id} style={styles.memberRow}>
                <View style={styles.memberAvatar}><Text style={styles.memberInitial}>{member.display_name?.slice(0, 1).toUpperCase() || 'U'}</Text></View>
                <View style={styles.memberCopy}>
                  <Text style={styles.memberName}>{member.display_name}</Text>
                  <Text style={styles.memberContact}>{member.email || member.phone || 'No contact listed'}</Text>
                  <Text style={styles.memberRole}>{team.roles?.[member.role]?.label || member.role}</Text>
                </View>
              </View>
            ))}

            <Text style={styles.sectionTitle}>Role requests ({team?.role_requests?.length || 0})</Text>
            {team?.role_requests?.length ? team.role_requests.map((request) => {
              const requestedRole = team.roles?.[request.role];
              const scopeLabel = requestedRole?.scope === 'pens'
                ? 'Assigned pens (comma-separated)'
                : requestedRole?.scope === 'pig_tags'
                  ? 'Assigned pig tag IDs (comma-separated)'
                  : null;
              const canReview = farmRole === 'owner'
                || (farmRole === 'farm_administrator' && request.role !== 'farm_administrator');
              const isReviewing = reviewingRequest === request.id;

              return (
                <View key={request.id} style={styles.requestCard}>
                  <Text style={styles.memberName}>{request.display_name}</Text>
                  <Text style={styles.memberContact}>{request.email || request.phone || 'No contact listed'}</Text>
                  <Text style={styles.memberRole}>{requestedRole?.label || request.role}</Text>
                  {scopeLabel ? (
                    <View style={styles.field}>
                      <Text style={styles.label}>{scopeLabel}</Text>
                      <TextInput
                        value={assignedScopes[request.id] || ''}
                        onChangeText={(value) => setAssignedScopes((current) => ({ ...current, [request.id]: value }))}
                        placeholder={requestedRole.scope === 'pens' ? 'Pen A, Pen B' : 'TAG-001, TAG-002'}
                        placeholderTextColor="#9AA49D"
                        autoCapitalize="characters"
                        style={styles.input}
                      />
                    </View>
                  ) : null}
                  {canReview ? (
                    <View style={styles.requestActions}>
                      <Pressable onPress={() => reviewRequest(request, 'approve')} disabled={isReviewing} style={[styles.approveButton, isReviewing && styles.disabled]}>
                        {isReviewing ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.actionButtonText}>Approve</Text>}
                      </Pressable>
                      <Pressable onPress={() => reviewRequest(request, 'reject')} disabled={isReviewing} style={[styles.rejectButton, isReviewing && styles.disabled]}>
                        <Text style={styles.rejectButtonText}>Reject</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={styles.reviewNote}>Only the farm owner can approve an administrator request.</Text>
                  )}
                </View>
              );
            }) : (
              <Text style={styles.emptyText}>No role requests waiting for approval.</Text>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 17, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: '#E8ECE6' },
  eyebrow: { color: '#246B4A', fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#1C2A22', fontSize: 22, fontWeight: '700', marginTop: 4 },
  close: { width: 35, height: 35, borderRadius: 12, backgroundColor: '#E9EEE8', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#516057', fontSize: 24, lineHeight: 26 },
  content: { padding: 18, paddingBottom: 36, width: '100%', maxWidth: 620, alignSelf: 'center' },
  loading: { alignItems: 'center', padding: 36 },
  loadingText: { color: '#79857D', fontSize: 11, marginTop: 10 },
  introCard: { backgroundColor: '#EAF2EB', borderRadius: 14, padding: 14, marginBottom: 17 },
  introTitle: { color: '#245B3E', fontSize: 12, fontWeight: '700' },
  introText: { color: '#597364', fontSize: 10, lineHeight: 15, marginTop: 5 },
  sectionTitle: { color: '#1C2A22', fontSize: 13, fontWeight: '700', marginTop: 10, marginBottom: 9 },
  field: { marginBottom: 12 },
  label: { color: '#39483E', fontSize: 10, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 43, borderWidth: 1, borderColor: '#E1E7E0', backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 11, color: '#1C2A22', fontSize: 12 },
  disabled: { opacity: 0.65 },
  memberRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 13, padding: 11, marginBottom: 8 },
  memberAvatar: { width: 38, height: 38, borderRadius: 13, backgroundColor: '#EAF2EB', alignItems: 'center', justifyContent: 'center' },
  memberInitial: { color: '#246B4A', fontSize: 14, fontWeight: '700' },
  memberCopy: { flex: 1, marginLeft: 10 },
  memberName: { color: '#27372D', fontSize: 10, fontWeight: '700' },
  memberContact: { color: '#7A857D', fontSize: 9, marginTop: 3 },
  memberRole: { color: '#39724F', fontSize: 9, fontWeight: '600', marginTop: 4 },
  requestCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 13, padding: 13, marginBottom: 9 },
  requestActions: { flexDirection: 'row', marginTop: 4 },
  approveButton: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#246B4A', marginRight: 6 },
  rejectButton: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7EDEC', marginLeft: 6 },
  actionButtonText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  rejectButtonText: { color: '#A93D37', fontSize: 10, fontWeight: '700' },
  reviewNote: { color: '#796333', fontSize: 9, lineHeight: 14, marginTop: 10 },
  emptyText: { color: '#879188', fontSize: 10, paddingVertical: 8 },
  error: { color: '#A93D37', fontSize: 11, lineHeight: 16, marginBottom: 12 },
  secondaryButton: { height: 42, borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  secondaryText: { color: '#526057', fontSize: 11, fontWeight: '600' },
});
