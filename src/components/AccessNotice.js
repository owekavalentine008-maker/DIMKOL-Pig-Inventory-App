import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function AccessNotice({ title = 'Access restricted', description }) {
  return (
    <View style={styles.container}>
      <View style={styles.icon}><Text style={styles.iconText}>!</Text></View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description || 'Your farm role does not allow this action. Contact the farm owner or administrator if you need access.'}</Text>
      <Link href="/account" asChild>
        <Pressable style={styles.button}><Text style={styles.buttonText}>View account and role</Text></Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: '#F6F7F2' },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: '#F5F0E2' },
  iconText: { color: '#8A6925', fontSize: 22, fontWeight: '700' },
  title: { color: '#1C2A22', fontSize: 16, fontWeight: '700', marginTop: 13, textAlign: 'center' },
  description: { color: '#79857D', fontSize: 11, lineHeight: 17, maxWidth: 300, textAlign: 'center', marginTop: 7 },
  button: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 10, backgroundColor: '#246B4A', marginTop: 15 },
  buttonText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
});
