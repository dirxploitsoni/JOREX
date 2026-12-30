// src/config/firebase.js
import { Platform } from 'react-native';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  browserLocalPersistence,
  setPersistence
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyB-s5o2Rj8sRTYSmW0N8RSrxlD-QmyxG4Q",
  authDomain: "jorex-efc89.firebaseapp.com",
  projectId: "jorex-efc89",
  storageBucket: "jorex-efc89.firebasestorage.app",
  messagingSenderId: "742414080911",
  appId: "1:742414080911:web:0a618d080ad9336619c9fa",
  measurementId: "G-1M7RL6N2NC"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

let auth;

if (Platform.OS === 'web') {
  auth = getAuth(app);
  setPersistence(auth, browserLocalPersistence).catch(() => {});
} else {
  // React Native (APK / mobile build) ke liye AsyncStorage persistence
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  const { getReactNativePersistence } = require('firebase/auth');
  try {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage)
    });
  } catch (e) {
    auth = getAuth(app);
  }
}

const db = getFirestore(app);

export { app, auth, db };
