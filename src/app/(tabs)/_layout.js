import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import { useSession } from '../../lib/SessionContext';

const colors = {
  green: '#246B4A',
  muted: '#829087',
};

export default function TabLayout() {
  const { session, loading } = useSession();

  if (Platform.OS !== 'web' && !loading && !session) {
    return <Redirect href="/account" withAnchor />;
  }

  if (Platform.OS !== 'web' && loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F7F2' }}>
        <ActivityIndicator color={colors.green} />
        <Text style={{ color: colors.muted, fontSize: 11, marginTop: 10 }}>Checking account access...</Text>
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height: 66,
          paddingTop: 8,
          paddingBottom: 8,
          borderTopColor: '#E8ECE6',
          backgroundColor: '#FFFFFF',
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          tabBarLabel: 'Overview',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 19 }}>⌂</Text>,
        }}
      />
      <Tabs.Screen
        name="pigs"
        options={{
          title: 'Pig inventory',
          tabBarLabel: 'Pigs',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 17 }}>◉</Text>,
        }}
      />
      <Tabs.Screen
        name="health"
        options={{
          title: 'Health',
          tabBarLabel: 'Health',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 17 }}>＋</Text>,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarLabel: 'More',
          tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>☰</Text>,
        }}
      />
    </Tabs>
  );
}
