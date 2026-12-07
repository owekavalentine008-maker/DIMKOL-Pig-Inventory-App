import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getRoleCatalog, registerAccount, requestRole, signIn, signOut } from '../lib/api';
import { useSession } from '../lib/SessionContext';
import { getRoleAccess } from '../lib/permissions';

const duplicateAccountMessage = 'An account already uses that email or phone number.';

const emptyForm = {
  identity: '',
  displayName: '',
  email: '',
  phone: '',
  role: 'worker',
  password: '',
};

export default function AccountScreen() {
  const { session, loading: loadingSession, token, activeFarm, activeFarmId, selectFarm, error: sessionError, authenticate, clearSession } = useSession();
  const [formMode, setFormMode] = useState('login');
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [roleCatalog, setRoleCatalog] = useState(null);
  const [roleError, setRoleError] = useState('');
  const isRegister = formMode === 'register';
  const pendingRequest = session?.pending_role_request;
  const canRetryRoleRequest = !session?.farms?.length && pendingRequest?.status === 'rejected';
  const needsRoleCatalog = isRegister || canRetryRoleRequest;
  const loadingRoles = needsRoleCatalog && !roleCatalog && !roleError;
  const roleChoices = Object.entries(roleCatalog || {}).filter(([, role]) => role.requestable);
  const selectedRole = roleCatalog?.[form.role];
  const activeAccess = getRoleAccess(activeFarm?.role);
  const visibleAccess = [
    ['Pig inventory', activeAccess.inventory],
    ['Health records', activeAccess.health],
  ].filter(([, permission]) => permission);
  const permissionLabel = (permission) => permission === 'manage' ? 'Manage' : permission === 'limited' ? 'Limited actions' : 'View only';

  useEffect(() => {
    if (!needsRoleCatalog) return undefined;
    let active = true;
    getRoleCatalog()
      .then(({ roles }) => {
        if (active) {
          setRoleCatalog(roles);
          setRoleError('');
        }
      })
      .catch((loadError) => { if (active) setRoleError(loadError.message || 'Could not load account roles.'); });
    return () => { active = false; };
  }, [needsRoleCatalog]);

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submitAccount() {
    setSubmitting(true);
    setError('');
    try {
      const result = isRegister
        ? await registerAccount({
          display_name: form.displayName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          role: form.role,
          password: form.password,
        })
        : await signIn(form.identity.trim(), form.password);
      const account = await authenticate(result.access_token);
      setForm(emptyForm);
      if (!isRegister && (account.farms?.length || account.user?.platform_role === 'super_admin')) {
        router.replace('/(tabs)');
      }
    } catch (submitError) {
      if (isRegister && submitError.message === duplicateAccountMessage) {
        setForm((current) => ({ ...current, identity: current.email.trim() || current.phone.trim() }));
        setFormMode('login');
        setError('This account already exists. Sign in using its registered email or phone and password.');
      } else {
        setError(submitError.message || 'Unable to connect your account.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function retryRoleRequest() {
    setSubmitting(true);
    setError('');
    try {
      await requestRole(token, form.role);
      await authenticate(token);
    } catch (requestError) {
      setError(requestError.message || 'Could not request farm access.');
    } finally {
      setSubmitting(false);
    }
  }

  async function refreshAccess() {
    setSubmitting(true);
    setError('');
    try {
      await authenticate(token);
    } catch (refreshError) {
      setError(refreshError.message || 'Could not refresh farm access.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignOut() {
    let remoteError;
    try {
      if (token) await signOut(token);
    } catch (signOutError) {
      remoteError = signOutError;
    }
    try {
      await clearSession();
      setError(remoteError ? 'Signed out on this device. The server could not revoke the session while offline.' : '');
    } catch (storageError) {
      Alert.alert('Could not clear this device session', storageError.message || 'Please try again.');
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>
            {session?.user?.platform_role === 'super_admin'
              ? 'SIGNED IN AS SUPER ADMIN'
              : activeFarm
                ? `SIGNED IN AS ${activeFarm.role.replace(/_/g, ' ').toUpperCase()}`
                : 'DIMKOL PIG INVENTORY'}
          </Text>
          <Text style={styles.title}>Account</Text>
        </View>
        <Pressable onPress={() => router.back()} accessibilityLabel="Close account" style={styles.close}><Text style={styles.closeText}>×</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {loadingSession ? (
          <View style={styles.loading}><ActivityIndicator color="#246B4A" /><Text style={styles.loadingText}>Checking your session...</Text></View>
        ) : session ? (
          <View style={styles.profileCard}>
            <View style={styles.profileIcon}><Text style={styles.profileInitial}>{session.user.display_name?.slice(0, 1).toUpperCase() || 'D'}</Text></View>
            <Text style={styles.profileName}>{session.user.display_name}</Text>
            <Text style={styles.profileContact}>{session.user.email || session.user.phone}</Text>
            <View style={styles.connectedBadge}><View style={styles.connectedDot} /><Text style={styles.connectedText}>XAMPP ACCOUNT CONNECTED</Text></View>
            {session.user.platform_role ? (
              <View style={styles.platformBadge}>
                <Text style={styles.platformBadgeText}>{session.user.platform_role.replace(/_/g, ' ').toUpperCase()}</Text>
              </View>
            ) : null}
            {pendingRequest && !activeFarm ? (
              <View style={styles.pendingAccessCard}>
                <Text style={styles.pendingAccessTitle}>
                  {pendingRequest.status === 'pending' ? 'Farm access awaiting approval' : 'Farm access request declined'}
                </Text>
                <Text style={styles.pendingAccessText}>
                  {pendingRequest.status === 'pending'
                    ? `Your request for ${pendingRequest.role.replace(/_/g, ' ')} access to ${pendingRequest.farm_name} is waiting for review.`
                    : `Your request for ${pendingRequest.role.replace(/_/g, ' ')} access was declined. You can request another role below.`}
                </Text>
                {pendingRequest.status === 'pending' ? (
                  <Pressable onPress={refreshAccess} disabled={submitting} style={styles.secondaryButton}>
                    {submitting ? <ActivityIndicator color="#246B4A" /> : <Text style={styles.secondaryText}>Refresh access status</Text>}
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {canRetryRoleRequest ? (
              <View style={styles.accessCard}>
                <Text style={styles.accessHeading}>REQUEST ANOTHER ROLE</Text>
                {loadingRoles ? (
                  <View style={styles.roleLoading}><ActivityIndicator color="#246B4A" /><Text style={styles.roleLoadingText}>Loading available roles...</Text></View>
                ) : roleChoices.map(([key, role]) => (
                  <Pressable key={key} onPress={() => updateField('role', key)} style={[styles.roleOption, form.role === key && styles.roleOptionSelected]}>
                    <View style={styles.roleOptionHeader}>
                      <Text style={styles.roleOptionTitle}>{role.label}</Text>
                      <View style={[styles.radio, form.role === key && styles.radioSelected]} />
                    </View>
                    <Text style={styles.roleOptionDescription}>{role.description}</Text>
                  </Pressable>
                ))}
                {roleError ? <Text accessibilityRole="alert" style={styles.error}>{roleError}</Text> : null}
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                <Pressable onPress={retryRoleRequest} disabled={submitting || loadingRoles || !selectedRole} style={[styles.submitButton, (submitting || loadingRoles) && styles.disabled]}>
                  {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Request access</Text>}
                </Pressable>
              </View>
            ) : null}
            {error && !canRetryRoleRequest ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Text style={styles.farmHeading}>Your farms</Text>
            {session.farms.map((farm) => (
              <View key={farm.id} style={styles.farmRow}>
                <View style={styles.farmIcon}><Text style={styles.farmGlyph}>⌂</Text></View>
                <View style={styles.farmCopy}>
                  <Text style={styles.farmName}>{farm.name}</Text>
                  <Text style={styles.farmRole}>{farm.role.replace(/_/g, ' ')}</Text>
                </View>
                <Pressable onPress={() => selectFarm(farm.id)} style={styles.farmSelect}>
                  <Text style={styles.farmSelectText}>{String(activeFarmId) === String(farm.id) ? 'ACTIVE' : 'Select'}</Text>
                </Pressable>
                {['owner', 'farm_administrator'].includes(farm.role) ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Review and approve access requests for ${farm.name}`}
                    onPress={() => router.push({ pathname: '/team', params: { farmId: String(farm.id) } })}
                    style={styles.teamButton}
                  >
                    <Text style={styles.teamButtonText}>Review requests</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            {activeFarm ? (
              <View style={styles.accessCard}>
                <Text style={styles.accessHeading}>CURRENT ROLE ACCESS</Text>
                {visibleAccess.length ? visibleAccess.map(([module, permission]) => (
                  <View key={module} style={styles.accessRow}>
                    <Text style={styles.accessModule}>{module}</Text>
                    <Text style={styles.accessPermission}>{permissionLabel(permission)}</Text>
                  </View>
                )) : <Text style={styles.accessEmpty}>No farm modules are assigned to this role.</Text>}
                <Text style={styles.accessNote}>Other modules are shown only when your role has access; planned modules are not active yet.</Text>
              </View>
            ) : null}
            <View style={styles.syncNotice}>
              <Text style={styles.syncTitle}>{activeFarm ? 'Shared pig inventory is enabled' : 'Farm inventory is not available yet'}</Text>
              <Text style={styles.syncDescription}>
                {activeFarm
                  ? `Pig records and actions allowed for your role use ${activeFarm.name}'s shared inventory. Existing device-only pig records are not uploaded. Health records remain on this device.`
                  : 'Shared inventory becomes available after your farm access is approved.'}
              </Text>
            </View>
            <Pressable onPress={handleSignOut} style={styles.secondaryButton}><Text style={styles.secondaryText}>Sign out</Text></Pressable>
          </View>
        ) : (
          <View style={styles.formCard}>
            <View style={styles.brandMark}><Text style={styles.brandGlyph}>D</Text></View>
            <Text style={styles.formTitle}>
              {isRegister ? `Request ${selectedRole?.label || 'farm access'}` : 'Welcome back'}
            </Text>
            <Text style={styles.formSubtitle}>
              {isRegister
                ? 'Choose your role and create an account. A farm owner or administrator must approve access before you can use farm features.'
                : 'Sign in with your email or phone. Your assigned farm role and available actions load from your account.'}
            </Text>
            {!session && sessionError ? <Text accessibilityRole="alert" style={styles.error}>{sessionError}</Text> : null}
            {Platform.OS === 'web' ? (
              <View style={styles.webNotice}>
                <Text style={styles.webNoticeText}>Web sign-in is active for this tab. The session is cleared when you reload or close the page; use the mobile app for secure stored sessions.</Text>
              </View>
            ) : null}

            {isRegister ? (
              <>
                <Field label="Your name" value={form.displayName} onChangeText={(text) => updateField('displayName', text)} placeholder="Full name" autoCapitalize="words" />
                <Text style={styles.label}>Choose your account role</Text>
                {loadingRoles ? (
                  <View style={styles.roleLoading}><ActivityIndicator color="#246B4A" /><Text style={styles.roleLoadingText}>Loading available roles...</Text></View>
                ) : (
                  <View style={styles.roleOptions}>
                    {roleChoices.map(([key, role]) => (
                      <Pressable key={key} onPress={() => updateField('role', key)} style={[styles.roleOption, form.role === key && styles.roleOptionSelected]}>
                        <View style={styles.roleOptionHeader}>
                          <Text style={styles.roleOptionTitle}>{role.label}</Text>
                          <View style={[styles.radio, form.role === key && styles.radioSelected]} />
                        </View>
                        <Text style={styles.roleOptionDescription}>{role.description}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                <Field label="Email (or phone below)" value={form.email} onChangeText={(text) => updateField('email', text)} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
                <Field label="Phone (or email above)" value={form.phone} onChangeText={(text) => updateField('phone', text)} placeholder="+1 555 0100" keyboardType="phone-pad" />
              </>
            ) : (
              <Field label="Email or phone" value={form.identity} onChangeText={(text) => updateField('identity', text)} placeholder="Email or phone number" autoCapitalize="none" />
            )}
            <Field key={isRegister ? 'register-password' : 'login-password'} label="Password" value={form.password} onChangeText={(text) => updateField('password', text)} placeholder={isRegister ? 'At least 10 characters' : 'Your password'} secureTextEntry />

            {roleError ? <Text accessibilityRole="alert" style={styles.error}>{roleError}</Text> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Pressable onPress={submitAccount} disabled={submitting || loadingRoles || (isRegister && !selectedRole)} style={[styles.submitButton, (submitting || loadingRoles || (isRegister && !selectedRole)) && styles.disabled]}>
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>{isRegister ? 'Request access' : 'Sign in'}</Text>}
            </Pressable>
            <Pressable onPress={() => { setFormMode(isRegister ? 'login' : 'register'); setError(''); }} style={styles.switchMode}>
              <Text style={styles.switchText}>{isRegister ? 'Already have an account? Sign in' : 'New to DIMKOL? Create an account'}</Text>
            </Pressable>
            {Platform.OS === 'web' ? (
              <Pressable onPress={() => router.push('/setup')} style={styles.setupLink}>
                <Text style={styles.setupLinkText}>First-time farm setup (XAMPP computer only)</Text>
              </Pressable>
            ) : null}
            {Platform.OS !== 'web' ? <Text style={styles.securityNote}>Your session token is stored securely on this device. Use HTTPS for production servers.</Text> : null}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, secureTextEntry, ...inputProps }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const input = (
    <TextInput
      {...inputProps}
      secureTextEntry={Boolean(secureTextEntry && !passwordVisible)}
      style={secureTextEntry ? [styles.input, styles.passwordInput] : styles.input}
      placeholderTextColor="#9AA49D"
      returnKeyType="next"
      underlineColorAndroid={secureTextEntry ? 'transparent' : undefined}
    />
  );

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {secureTextEntry ? (
        <View style={styles.passwordInputContainer}>
          {input}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${passwordVisible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            onPress={() => setPasswordVisible((visible) => !visible)}
            style={styles.passwordToggle}
          >
            <Text style={styles.passwordToggleText}>{passwordVisible ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>
      ) : input}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F7F2' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 17, paddingBottom: 13, borderBottomWidth: 1, borderBottomColor: '#E8ECE6' },
  eyebrow: { color: '#246B4A', fontSize: 9, fontWeight: '700', letterSpacing: 1.2 },
  title: { color: '#1C2A22', fontSize: 22, fontWeight: '700', marginTop: 4 },
  close: { width: 35, height: 35, borderRadius: 12, backgroundColor: '#E9EEE8', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#516057', fontSize: 24, lineHeight: 26 },
  content: { padding: 20, paddingBottom: 34, width: '100%', maxWidth: 540, alignSelf: 'center' },
  loading: { alignItems: 'center', padding: 36 },
  loadingText: { color: '#79857D', fontSize: 11, marginTop: 10 },
  formCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 18, padding: 19 },
  brandMark: { width: 45, height: 45, borderRadius: 15, backgroundColor: '#E9F1EA', alignItems: 'center', justifyContent: 'center' },
  brandGlyph: { color: '#246B4A', fontSize: 19, fontWeight: '700' },
  formTitle: { color: '#1C2A22', fontSize: 19, fontWeight: '700', marginTop: 16 },
  formSubtitle: { color: '#79857D', fontSize: 11, lineHeight: 17, marginTop: 5, marginBottom: 18 },
  field: { marginBottom: 13 },
  label: { color: '#39483E', fontSize: 10, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 44, borderWidth: 1, borderColor: '#E1E7E0', backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 11, color: '#1C2A22', fontSize: 12 },
  passwordInputContainer: { minHeight: 44, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E1E7E0', backgroundColor: '#FFFFFF', borderRadius: 10 },
  passwordInput: { flex: 1, minHeight: 42, borderWidth: 0, backgroundColor: 'transparent' },
  passwordToggle: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12 },
  passwordToggleText: { color: '#246B4A', fontSize: 10, fontWeight: '700' },
  roleLoading: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 10, marginBottom: 12 },
  roleLoadingText: { color: '#79857D', fontSize: 10, marginLeft: 8 },
  roleOptions: { marginBottom: 11 },
  roleOption: { borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 10, padding: 9, marginBottom: 6 },
  roleOptionSelected: { borderColor: '#4C8A68', backgroundColor: '#F2F7F2' },
  roleOptionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roleOptionTitle: { color: '#27372D', fontSize: 10, fontWeight: '700', flex: 1, paddingRight: 8 },
  roleOptionDescription: { color: '#79857D', fontSize: 9, lineHeight: 13, marginTop: 4 },
  radio: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: '#B8C2B9' },
  radioSelected: { borderWidth: 5, borderColor: '#246B4A' },
  error: { color: '#A93D37', fontSize: 11, lineHeight: 16, marginBottom: 12 },
  submitButton: { height: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#246B4A', marginTop: 4 },
  submitText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  disabled: { opacity: 0.65 },
  switchMode: { alignItems: 'center', paddingTop: 15, paddingBottom: 8 },
  switchText: { color: '#246B4A', fontSize: 11, fontWeight: '600' },
  setupLink: { alignItems: 'center', paddingVertical: 8 },
  setupLinkText: { color: '#617067', fontSize: 10, fontWeight: '600', textDecorationLine: 'underline' },
  securityNote: { color: '#89938B', fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 9 },
  webNotice: { backgroundColor: '#F5F2E9', borderRadius: 10, padding: 10, marginBottom: 14 },
  webNoticeText: { color: '#796333', fontSize: 10, lineHeight: 15 },
  profileCard: { alignItems: 'center', padding: 19, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 18 },
  profileIcon: { width: 58, height: 58, borderRadius: 20, backgroundColor: '#E9F1EA', alignItems: 'center', justifyContent: 'center' },
  profileInitial: { color: '#246B4A', fontSize: 22, fontWeight: '700' },
  profileName: { color: '#1C2A22', fontSize: 17, fontWeight: '700', marginTop: 12 },
  profileContact: { color: '#79857D', fontSize: 11, marginTop: 4 },
  connectedBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 6, backgroundColor: '#EAF2EB', borderRadius: 20, marginTop: 12 },
  connectedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#36825C', marginRight: 6 },
  connectedText: { color: '#36704E', fontSize: 8, fontWeight: '700', letterSpacing: 0.4 },
  platformBadge: { backgroundColor: '#F1ECDA', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, marginTop: 8 },
  platformBadgeText: { color: '#705B2A', fontSize: 8, fontWeight: '700', letterSpacing: 0.4 },
  farmHeading: { alignSelf: 'stretch', color: '#1C2A22', fontSize: 12, fontWeight: '700', textAlign: 'left', marginTop: 22, marginBottom: 9 },
  farmRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', padding: 10, borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 12, marginBottom: 8 },
  farmIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#EEF2EA', alignItems: 'center', justifyContent: 'center' },
  farmGlyph: { color: '#246B4A', fontSize: 18 },
  farmCopy: { flex: 1, marginLeft: 10 },
  farmName: { color: '#25352B', fontSize: 11, fontWeight: '700' },
  farmRole: { color: '#79857D', fontSize: 9, marginTop: 3, textTransform: 'capitalize' },
  farmSelect: { paddingHorizontal: 8, paddingVertical: 7, marginRight: 6 },
  farmSelectText: { color: '#39724F', fontSize: 8, fontWeight: '700' },
  teamButton: { backgroundColor: '#EAF2EB', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 8 },
  teamButtonText: { color: '#246B4A', fontSize: 9, fontWeight: '700' },
  accessCard: { alignSelf: 'stretch', backgroundColor: '#F6F8F4', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 12, padding: 11, marginTop: 8 },
  accessHeading: { color: '#617067', fontSize: 8, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
  accessRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  accessModule: { color: '#39483E', fontSize: 10, fontWeight: '600' },
  accessPermission: { color: '#39724F', fontSize: 9, fontWeight: '700' },
  accessEmpty: { color: '#79857D', fontSize: 9, paddingVertical: 5 },
  accessNote: { color: '#89938B', fontSize: 8, lineHeight: 12, marginTop: 5 },
  pendingAccessCard: { alignSelf: 'stretch', backgroundColor: '#F5F2E9', borderWidth: 1, borderColor: '#E9E0C8', borderRadius: 12, padding: 12, marginTop: 15 },
  pendingAccessTitle: { color: '#695626', fontSize: 11, fontWeight: '700' },
  pendingAccessText: { color: '#796B4B', fontSize: 9, lineHeight: 14, marginTop: 5 },
  syncNotice: { alignSelf: 'stretch', backgroundColor: '#F5F2E9', padding: 11, borderRadius: 11, marginTop: 9 },
  syncTitle: { color: '#7A6128', fontSize: 10, fontWeight: '700' },
  syncDescription: { color: '#887B5D', fontSize: 9, lineHeight: 14, marginTop: 4 },
  secondaryButton: { height: 43, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 11, marginTop: 15 },
  secondaryText: { color: '#526057', fontSize: 11, fontWeight: '600' },
});
