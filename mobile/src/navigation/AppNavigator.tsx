import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { View, Text, StyleSheet, Platform, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GroupChatScreen from '../screens/GroupChatScreen';
import GroupCustomChatScreen from '../screens/GroupCustomChatScreen';
import ChatsScreen from '../screens/ChatsScreen';
import UsersScreen from '../screens/UsersScreen';
import ProfileScreen from '../screens/ProfileScreen';
import DMChatScreen from '../screens/DMChatScreen';
import UserProfileScreen from '../screens/UserProfileScreen';
import AdminScreen from '../screens/AdminScreen';
import LegalScreen from '../screens/LegalScreen';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import { getChats } from '../api/chats';
import { useTheme } from '../theme/useTheme';
import { useWebSocket } from '../hooks/useWebSocket';

// Root stack types (modal screens on top of tabs)
export type RootStackParamList = {
  MainTabs: undefined;
  DMChat: {
    chatId: string;
    userId: string;
    userName: string;
  };
  GroupCustomChat: {
    chatId: string;
    groupName: string;
  };
  UserProfile: {
    userId: string;
  };
  Admin: undefined;
  Legal: undefined;
};

// Tab types
export type MainTabParamList = {
  GroupChat: undefined;
  Users: undefined;
  Chats: undefined;
  Profile: undefined;
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const TabBarIcon = ({
  name,
  focused,
  badge,
  activeColor,
  inactiveColor,
}: {
  name: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  badge?: number;
  activeColor: string;
  inactiveColor: string;
}) => (
  <View style={tabStyles.iconWrapper}>
    <Ionicons
      name={name}
      size={24}
      color={focused ? activeColor : inactiveColor}
    />
    {badge && badge > 0 ? (
      <View style={[tabStyles.badge, { backgroundColor: activeColor }]}>
        <Text style={tabStyles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
      </View>
    ) : null}
  </View>
);

const tabStyles = StyleSheet.create({
  iconWrapper: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    borderRadius: 10,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 11,
  },
});

const MainTabs: React.FC = () => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  useWebSocket(); // Глобальное подключение WS — сообщения приходят на любом табе
  const tabBarHeight = 52 + Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 0);

  // DM unread badge для вкладки «Личка»
  const { data: chats } = useQuery({ queryKey: ['chats'], queryFn: getChats, refetchInterval: 30000 });
  const { data: unreadCounts = {} } = useQuery({
    queryKey: ['unread'],
    queryFn: () =>
      apiClient
        .get<{ ok: boolean; data: Record<string, number> }>('/api/messages/unread')
        .then((r) => r.data.data ?? {})
        .catch(() => ({} as Record<string, number>)),
    refetchInterval: 15000,
  });
  const dmUnread = (chats ?? [])
    .filter((c) => c.type === 'direct')
    .reduce((sum, c) => sum + (unreadCounts[c.id] ?? 0), 0);

  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.honey,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: tabBarHeight,
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
        },
        headerStyle: {
          backgroundColor: colors.bg,
          shadowColor: 'transparent',
          elevation: 0,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: '700',
          fontSize: 17,
          color: colors.text,
        },
        headerRight: () => (
          <Text style={{ marginRight: 12, fontSize: 20 }}>🐝</Text>
        ),
      }}
    >
      <Tab.Screen
        name="GroupChat"
        component={GroupChatScreen}
        options={{
          headerTitle: () => (
            <View style={tabStyles.headerRow}>
              <Image
                source={require('../../assets/icon.png')}
                style={tabStyles.headerIcon}
              />
              <View>
                <Text style={[tabStyles.headerTitle, { color: colors.text }]}>Апи-Домик. Тюмень</Text>
                <Text style={[tabStyles.headerSubtitle, { color: colors.textMuted }]}>Мессенджер сообщества</Text>
              </View>
            </View>
          ),
          headerTitleAlign: 'left',
          headerTitleContainerStyle: { left: 0, right: 0 },
          tabBarLabel: 'Чат',
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              name={focused ? 'chatbubbles' : 'chatbubbles-outline'}
              focused={focused}
              activeColor={colors.honey}
              inactiveColor={colors.textMuted}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Users"
        component={UsersScreen}
        options={{
          title: 'Участники',
          tabBarLabel: 'Участники',
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              name={focused ? 'people' : 'people-outline'}
              focused={focused}
              activeColor={colors.honey}
              inactiveColor={colors.textMuted}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Chats"
        component={ChatsScreen}
        options={{
          title: 'Сообщения',
          tabBarLabel: 'Личка',
          tabBarBadge: dmUnread > 0 ? (dmUnread > 99 ? '99+' : dmUnread) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.honey, color: '#fff', fontSize: 11, fontWeight: '700' },
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              name={focused ? 'mail' : 'mail-outline'}
              focused={focused}
              activeColor={colors.honey}
              inactiveColor={colors.textMuted}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Мой профиль',
          tabBarLabel: 'Профиль',
          tabBarIcon: ({ focused }) => (
            <TabBarIcon
              name={focused ? 'person' : 'person-outline'}
              focused={focused}
              activeColor={colors.honey}
              inactiveColor={colors.textMuted}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const AppNavigator: React.FC = () => {
  const { colors } = useTheme();

  return (
    <RootStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.honey,
        headerTitleStyle: { fontWeight: '700', color: colors.text },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bgPanel },
      }}
    >
      <RootStack.Screen
        name="MainTabs"
        component={MainTabs}
        options={{ headerShown: false }}
      />
      <RootStack.Screen
        name="DMChat"
        component={DMChatScreen}
        options={({ route }) => ({
          title: route.params.userName,
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
          animation: 'slide_from_right',
          headerBackTitle: '',
        })}
      />
      <RootStack.Screen
        name="GroupCustomChat"
        component={GroupCustomChatScreen}
        options={({ route }) => ({
          title: route.params.groupName,
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
          animation: 'slide_from_right',
          headerBackTitle: '',
        })}
      />
      <RootStack.Screen
        name="UserProfile"
        component={UserProfileScreen}
        options={{
          title: 'Профиль',
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
          animation: 'slide_from_right',
          headerBackTitle: '',
        }}
      />
      <RootStack.Screen
        name="Admin"
        component={AdminScreen}
        options={{ title: 'Админ-панель' }}
      />
      <RootStack.Screen
        name="Legal"
        component={LegalScreen}
        options={{ title: 'Правовая информация' }}
      />
    </RootStack.Navigator>
  );
};

export default AppNavigator;
