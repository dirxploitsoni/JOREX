import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './config/firebase';

import SplashScreen from './screens/SplashScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import LoginScreen from './screens/LoginScreen';
import HomeScreen from './screens/HomeScreen';
import ChatScreen from './screens/ChatScreen';

export default function App() {
  const [stage, setStage] = useState('splash'); // 'splash' | 'onboarding' | 'auth' | 'home' | 'chat'
  const [user, setUser] = useState(null);
  const [activeChat, setActiveChat] = useState(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setStage((prev) => (prev === 'chat' ? 'chat' : 'home'));
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = async ({ email, password }) => {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    setUser(cred.user);
    setStage('home');
  };

  const handleSignUp = async ({ name, email, password }) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const cleanUsername = email
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '');

    if (name) {
      await updateProfile(cred.user, { displayName: name });
    }

    await setDoc(
      doc(db, 'users', cred.user.uid),
      {
        uid: cred.user.uid,
        name: name || cleanUsername,
        username: cleanUsername,
        email: email.toLowerCase(),
        createdAt: serverTimestamp()
      },
      { merge: true }
    );

    setUser(cred.user);
    setStage('home');
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS === 'web' && {
          height: '100dvh',
          maxHeight: '100dvh',
          minHeight: '100dvh',
          overflow: 'hidden'
        }
      ]}
    >
      {stage === 'splash' && (
        <SplashScreen
          onFinish={() => setStage(user ? 'home' : 'onboarding')}
        />
      )}

      {stage === 'onboarding' && (
        <OnboardingScreen onComplete={() => setStage('auth')} />
      )}

      {stage === 'auth' && (
        <LoginScreen
          onSignIn={handleSignIn}
          onSignUp={handleSignUp}
          onAuthSuccess={() => setStage('home')}
        />
      )}

      {stage === 'home' && (
        <HomeScreen
          currentUser={user}
          onOpenChat={(chatItem) => {
            setActiveChat(chatItem);
            setStage('chat');
          }}
          onLoggedOut={() => {
            setActiveChat(null);
            setStage('auth');
          }}
        />
      )}

      {stage === 'chat' && (
        <ChatScreen
          conversation={activeChat}
          currentUser={user}
          onBack={() => setStage('home')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden'
  }
});
