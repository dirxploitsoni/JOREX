import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../config/firebase.js';

import SplashScreen from '../screens/SplashScreen.jsx';
import OnboardingScreen from '../screens/OnboardingScreen.jsx';
import LoginScreen from '../screens/LoginScreen.jsx';
import HomeScreen from '../screens/HomeScreen.jsx';
import NewChatScreen from '../screens/NewChatScreen.jsx';
import CreateGroupScreen from '../screens/CreateGroupScreen.jsx';
import ChatScreen from '../screens/ChatScreen.jsx';

export default function AppNavigator() {
  const [showSplash, setShowSplash] = useState(true);
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [passedOnboarding, setPassedOnboarding] = useState(false);
  const [stack, setStack] = useState([{ name: 'Home', params: {} }]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        setStack([{ name: 'Home', params: {} }]);
      }
    });
    return unsub;
  }, []);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  const navigation = {
    navigate: (name, params = {}) => {
      setStack((prev) => [...prev, { name, params }]);
    },
    replace: (name, params = {}) => {
      setStack((prev) => [...prev.slice(0, -1), { name, params }]);
    },
    goBack: () => {
      setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
    },
    setOptions: () => {}
  };

  if (showSplash || !authReady) {
    return <SplashScreen onFinish={handleSplashFinish} />;
  }

  if (!user) {
    if (!passedOnboarding) {
      return (
        <OnboardingScreen onComplete={() => setPassedOnboarding(true)} />
      );
    }
    return <LoginScreen />;
  }

  const currentRoute = stack[stack.length - 1] || { name: 'Home', params: {} };
  const canGoBack = stack.length > 1;

  const getHeaderTitle = () => {
    switch (currentRoute.name) {
      case 'NewChat':
        return 'New Individual Chat';
      case 'CreateGroup':
        return 'Create Group';
      case 'Chat':
        return currentRoute.params?.title || 'Chat';
      default:
        return 'Jorex Chats';
    }
  };

  const handleLogout = async () => {
    try {
      if (auth.currentUser?.uid) {
        await setDoc(
          doc(db, 'users', auth.currentUser.uid),
          { isOnline: false, lastSeen: serverTimestamp() },
          { merge: true }
        );
      }
      setPassedOnboarding(false);
      await signOut(auth);
    } catch (e) {
      console.log('Logout error:', e);
    }
  };

  const renderScreen = () => {
    switch (currentRoute.name) {
      case 'NewChat':
        return <NewChatScreen navigation={navigation} route={currentRoute} />;
      case 'CreateGroup':
        return <CreateGroupScreen navigation={navigation} route={currentRoute} />;
      case 'Chat':
        return <ChatScreen navigation={navigation} route={currentRoute} />;
      case 'Home':
      default:
        return <HomeScreen navigation={navigation} route={currentRoute} />;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {canGoBack && (
            <TouchableOpacity onPress={navigation.goBack} style={styles.backBtn}>
              <Text style={styles.backText}>← Back</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.headerTitle} numberOfLines={1}>
            {getHeaderTitle()}
          </Text>
        </View>

        {currentRoute.name === 'Home' && (
          <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.body}>{renderScreen()}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    minHeight: '100vh'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0'
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1
  },
  backBtn: {
    marginRight: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#F1F5F9'
  },
  backText: {
    color: '#2563EB',
    fontWeight: '600',
    fontSize: 13
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '700',
    flex: 1
  },
  logoutBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA'
  },
  logoutText: {
    color: '#DC2626',
    fontWeight: '600',
    fontSize: 13
  },
  body: {
    flex: 1
  }
});
