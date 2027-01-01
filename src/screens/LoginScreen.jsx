import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  ActivityIndicator
} from 'react-native';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

import loginVector from '../assets/auth-login.png';
import signupVector from '../assets/auth-signup.png';

export const FULL_NAME_MIN = 2;
export const FULL_NAME_MAX = 30;
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

function normalizeUsername(raw = '') {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, USERNAME_MAX);
}

function sanitizeFullName(raw = '') {
  return raw.replace(/\s+/g, ' ').slice(0, FULL_NAME_MAX);
}

export default function LoginScreen({
  onAuthSuccess,
  onSignIn,
  onSignUp
}) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const stageOpacity = useRef(new Animated.Value(1)).current;
  const stageShiftY = useRef(new Animated.Value(0)).current;

  const isLogin = mode === 'login';

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, []);

  useEffect(() => {
    setErrorMsg('');
    stageOpacity.setValue(0.18);
    stageShiftY.setValue(10);

    Animated.parallel([
      Animated.timing(stageOpacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false
      }),
      Animated.timing(stageShiftY, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false
      })
    ]).start();
  }, [mode, stageOpacity, stageShiftY]);

  const switchMode = (nextMode) => {
    if (nextMode === mode || submitting) return;
    setMode(nextMode);
  };

  const formatFirebaseError = (err) => {
    if (err?.message === 'USERNAME_TAKEN') {
      return 'This username is already taken. Choose another one.';
    }
    const code = err?.code || '';
    if (code.includes('auth/invalid-email')) return 'Invalid email address.';
    if (code.includes('auth/user-not-found')) {
      return 'No account found with this email.';
    }
    if (
      code.includes('auth/wrong-password') ||
      code.includes('auth/invalid-credential')
    ) {
      return 'Incorrect email or password.';
    }
    if (code.includes('auth/email-already-in-use')) {
      return 'This email is already registered.';
    }
    if (code.includes('auth/weak-password')) {
      return 'Password should be at least 6 characters.';
    }
    return err?.message || 'Authentication failed. Try again.';
  };

  const handleSubmit = async () => {
    setErrorMsg('');
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = sanitizeFullName(name).trim();
    const cleanUsername = normalizeUsername(username);

    if (!isLogin) {
      if (trimmedName.length < FULL_NAME_MIN) {
        setErrorMsg(
          `Full name must be at least ${FULL_NAME_MIN} characters.`
        );
        return;
      }
      if (trimmedName.length > FULL_NAME_MAX) {
        setErrorMsg(
          `Full name cannot exceed ${FULL_NAME_MAX} characters.`
        );
        return;
      }
      if (cleanUsername.length < USERNAME_MIN) {
        setErrorMsg(
          `Username must be at least ${USERNAME_MIN} characters (letters, numbers, . or _).`
        );
        return;
      }
      if (cleanUsername.length > USERNAME_MAX) {
        setErrorMsg(
          `Username cannot exceed ${USERNAME_MAX} characters.`
        );
        return;
      }
    }
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    try {
      setSubmitting(true);

      if (isLogin) {
        if (typeof onSignIn === 'function') {
          await onSignIn({ email: trimmedEmail, password });
        } else {
          const cred = await signInWithEmailAndPassword(
            auth,
            trimmedEmail,
            password
          );
          if (typeof onAuthSuccess === 'function') {
            await onAuthSuccess({
              mode: 'login',
              user: cred.user,
              email: trimmedEmail
            });
          }
        }
      } else {
        if (typeof onSignUp === 'function') {
          await onSignUp({
            name: trimmedName,
            username: cleanUsername,
            email: trimmedEmail,
            password
          });
        } else {
          const cred = await createUserWithEmailAndPassword(
            auth,
            trimmedEmail,
            password
          );
          const uid = cred.user.uid;

          try {
            await runTransaction(db, async (tx) => {
              const unameRef = doc(db, 'usernames', cleanUsername);
              const unameSnap = await tx.get(unameRef);
              if (unameSnap.exists()) {
                throw new Error('USERNAME_TAKEN');
              }

              tx.set(unameRef, {
                uid,
                username: cleanUsername,
                createdAt: serverTimestamp()
              });

              tx.set(
                doc(db, 'users', uid),
                {
                  uid,
                  name: trimmedName,
                  username: cleanUsername,
                  tick: false,
                  createdAt: serverTimestamp()
                },
                { merge: true }
              );
            });
          } catch (txErr) {
            // Roll back auth account if username was already claimed
            await cred.user.delete().catch(() => {});
            throw txErr;
          }

          await updateProfile(cred.user, { displayName: trimmedName }).catch(
            () => {}
          );

          if (typeof onAuthSuccess === 'function') {
            await onAuthSuccess({
              mode: 'signup',
              user: cred.user,
              name: trimmedName,
              username: cleanUsername
            });
          }
        }
      }
    } catch (err) {
      setErrorMsg(formatFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        Platform.OS === 'web' && {
          height: '100dvh',
          maxHeight: '100dvh',
          minHeight: '100dvh',
          overflow: 'hidden'
        }
      ]}
    >
      <Animated.View
        style={[
          styles.mainStack,
          {
            opacity: stageOpacity,
            transform: [{ translateY: stageShiftY }]
          }
        ]}
      >
        <View style={styles.vectorBox}>
          <Animated.Image
            source={isLogin ? loginVector : signupVector}
            style={[
              styles.vectorImg,
              Platform.OS === 'web' && {
                filter: 'invert(1)'
              }
            ]}
            resizeMode="contain"
          />
        </View>

        <View style={styles.formSection}>
          <Text style={styles.heading}>
            {isLogin ? 'Welcome back.' : 'Create account.'}
          </Text>
          <Text style={styles.subText}>
            {isLogin
              ? 'Sign in to continue your chats.'
              : 'Pick a unique username and start messaging.'}
          </Text>

          <View style={styles.inputsGroup}>
            {!isLogin && (
              <>
                <View style={styles.inputWrapper}>
                  <Text style={styles.label}>Full Name</Text>
                  <TextInput
                    value={name}
                    onChangeText={(val) => setName(sanitizeFullName(val))}
                    placeholder="Enter your full name"
                    placeholderTextColor="#9CA3AF"
                    style={styles.input}
                    autoCapitalize="words"
                    maxLength={FULL_NAME_MAX}
                  />
                </View>

                <View style={styles.inputWrapper}>
                  <Text style={styles.label}>Username (Unique)</Text>
                  <TextInput
                    value={username}
                    onChangeText={(val) => setUsername(normalizeUsername(val))}
                    placeholder="e.g. aarav_verma"
                    placeholderTextColor="#9CA3AF"
                    style={styles.input}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={USERNAME_MAX}
                  />
                </View>
              </>
            )}

            <View style={styles.inputWrapper}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="name@example.com"
                placeholderTextColor="#9CA3AF"
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="At least 6 characters"
                placeholderTextColor="#9CA3AF"
                style={styles.input}
                secureTextEntry
              />
            </View>
          </View>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
        </View>

        <View style={styles.bottomSection}>
          <TouchableOpacity
            style={[styles.submitBtn, submitting && styles.disabledBtn]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.submitText}>
                {isLogin ? 'Log In' : 'Sign Up'}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.switchRow}>
            <Text style={styles.switchHint}>
              {isLogin ? 'New here?' : 'Already have an account?'}
            </Text>
            <TouchableOpacity
              onPress={() => switchMode(isLogin ? 'signup' : 'login')}
              activeOpacity={0.75}
            >
              <Text style={styles.switchLink}>
                {isLogin ? 'Create Account' : 'Log In'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 20,
    overflow: 'hidden'
  },
  mainStack: {
    flex: 1,
    width: '100%',
    justifyContent: 'space-between'
  },
  vectorBox: {
    width: '100%',
    height: 250,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0
  },
  vectorImg: {
    width: '96%',
    maxWidth: 320,
    height: 200
  },
  formSection: {
    width: '100%',
    justifyContent: 'center'
  },
  heading: {
    fontSize: 25,
    fontWeight: '700',
    color: '#111111',
    letterSpacing: -0.6,
    marginBottom: 2
  },
  subText: {
    fontSize: 13,
    color: '#52525B',
    marginBottom: 10
  },
  inputsGroup: {
    gap: 8
  },
  inputWrapper: {
    gap: 3
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#18181B'
  },
  input: {
    height: 43,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    borderRadius: 11,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#111111',
    backgroundColor: '#FAFAFA'
  },
  errorText: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '600',
    color: '#111111',
    backgroundColor: '#F4F4F5',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#111111'
  },
  bottomSection: {
    width: '100%',
    gap: 10,
    paddingTop: 8,
    flexShrink: 0
  },
  submitBtn: {
    height: 52,
    borderRadius: 13,
    backgroundColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  disabledBtn: {
    opacity: 0.65
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  switchHint: {
    fontSize: 13,
    color: '#52525B'
  },
  switchLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111111',
    textDecorationLine: 'underline'
  }
});
