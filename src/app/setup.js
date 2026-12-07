import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { getSetupStatus, initializeFarmSetup } from '../lib/api';

const initialForm = {
  farm_name: 'DIMKOL Pig Farm',
  display_name: '',
  email: '',
  phone: '',
  password: '',
  password_confirmation: '',
};

export default function SetupScreen() {
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getSetupStatus()
      .then((result) => { if (active) setStatus(result); })
      .catch((statusError) => { if (active) setError(statusError.message || 'Could not check farm setup.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submitSetup() {
    setSubmitting(true);
    setError('');
    try {
      await initializeFarmSetup({
        ...form,
        farm_name: form.farm_name.trim(),
        display_name: form.display_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      });
      setComplete(true);
      setStatus({ state: 'ready', local_setup_allowed: false });
      setForm(initialForm);
    } catch (setupError) {
      setError(setupError.message || 'Could not initialize the farm.');
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit = form.farm_name.trim()
    && form.display_name.trim()
    && (form.email.trim() || form.phone.trim())
    && form.password.length >= 10
    && form.password === form.password_confirmation;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>DIMKOL PIG INVENTORY</Text>
          <Text style={styles.title}>Initial farm setup</Text>
        </View>
        <Pressable onPress={() => router.back()} accessibilityLabel="Close setup" style={styles.close}>
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          {loading ? (
            <View style={styles.loading}><ActivityIndicator color="#246B4A" /><Text style={styles.muted}>Checking setup status...</Text></View>
          ) : complete ? (
            <>
              <Text style={styles.heading}>Farm is ready</Text>
              <Text style={styles.description}>The initial owner account has been created. Sign in from Expo Go with the contact and password you entered. Registration requests can now be reviewed by the owner.</Text>
              <Pressable onPress={() => router.replace('/account')} style={styles.button}>
                <Text style={styles.buttonText}>Go to account</Text>
              </Pressable>
            </>
          ) : status?.state === 'ready' ? (
            <>
              <Text style={styles.heading}>Farm already configured</Text>
              <Text style={styles.description}>Initial setup is closed. Sign in with an existing farm account from the mobile app.</Text>
              <Pressable onPress={() => router.replace('/account')} style={styles.secondaryButton}>
                <Text style={styles.secondaryText}>Go to account</Text>
              </Pressable>
            </>
          ) : status?.state === 'needs_admin' ? (
            <>
              <Text style={styles.heading}>Administrator setup needed</Text>
              <Text style={styles.description}>This database contains partial farm or account data. For safety, the one-time setup cannot claim existing records. Ask a database administrator to resolve the setup.</Text>
            </>
          ) : status === null ? (
            <>
              <Text style={styles.heading}>Setup status unavailable</Text>
              <Text style={styles.description}>Connect to the local XAMPP API, then try again.</Text>
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Pressable
                onPress={() => {
                  setError('');
                  setStatus(null);
                  setLoading(true);
                  setReloadKey((current) => current + 1);
                }}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryText}>Retry</Text>
              </Pressable>
            </>
          ) : !status?.local_setup_allowed || Platform.OS !== 'web' ? (
            <>
              <Text style={styles.heading}>Open setup on the XAMPP computer</Text>
              <Text style={styles.description}>The first farm owner must be created from a browser on the computer running XAMPP. Setup is blocked from phones and other network devices.</Text>
            </>
          ) : (
            <>
              <Text style={styles.heading}>Create the farm and owner account</Text>
              <Text style={styles.description}>This one-time local setup creates the farm and its first owner. The owner chooses their own password; setup closes after completion.</Text>
              <SetupField label="Farm name" value={form.farm_name} onChangeText={(value) => updateField('farm_name', value)} placeholder="DIMKOL Pig Farm" />
              <SetupField label="Owner name" value={form.display_name} onChangeText={(value) => updateField('display_name', value)} placeholder="Full name" autoCapitalize="words" />
              <SetupField label="Email (or phone below)" value={form.email} onChangeText={(value) => updateField('email', value)} placeholder="owner@example.com" keyboardType="email-address" autoCapitalize="none" />
              <SetupField label="Phone (or email above)" value={form.phone} onChangeText={(value) => updateField('phone', value)} placeholder="+1 555 0100" keyboardType="phone-pad" />
              <SetupField label="Owner password" value={form.password} onChangeText={(value) => updateField('password', value)} placeholder="At least 10 characters" secureTextEntry />
              <SetupField label="Confirm password" value={form.password_confirmation} onChangeText={(value) => updateField('password_confirmation', value)} placeholder="Re-enter password" secureTextEntry />
              {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Pressable onPress={submitSetup} disabled={submitting || !canSubmit} style={[styles.button, (submitting || !canSubmit) && styles.disabled]}>
                {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Create farm and owner</Text>}
              </Pressable>
              <Text style={styles.securityNote}>Only the XAMPP computer can complete setup. Passwords are stored as hashes.</Text>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function SetupField({ label, secureTextEntry, ...inputProps }) {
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
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8ECE6', borderRadius: 18, padding: 19 },
  loading: { alignItems: 'center', padding: 28 },
  muted: { color: '#79857D', fontSize: 11, marginTop: 10 },
  heading: { color: '#1C2A22', fontSize: 18, fontWeight: '700' },
  description: { color: '#79857D', fontSize: 11, lineHeight: 17, marginTop: 7, marginBottom: 16 },
  field: { marginBottom: 13 },
  label: { color: '#39483E', fontSize: 10, fontWeight: '700', marginBottom: 6 },
  input: { minHeight: 44, borderWidth: 1, borderColor: '#E1E7E0', backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 11, color: '#1C2A22', fontSize: 12 },
  passwordInputContainer: { minHeight: 44, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E1E7E0', backgroundColor: '#FFFFFF', borderRadius: 10 },
  passwordInput: { flex: 1, minHeight: 42, borderWidth: 0, backgroundColor: 'transparent' },
  passwordToggle: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12 },
  passwordToggleText: { color: '#246B4A', fontSize: 10, fontWeight: '700' },
  button: { minHeight: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#246B4A', marginTop: 4 },
  buttonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  secondaryButton: { height: 43, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E1E7E0', borderRadius: 11 },
  secondaryText: { color: '#526057', fontSize: 11, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  error: { color: '#A93D37', fontSize: 11, lineHeight: 16, marginBottom: 12 },
  securityNote: { color: '#89938B', fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 10 },
});
