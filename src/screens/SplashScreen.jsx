import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Animated,
  Easing,
  Platform
} from 'react-native';

import jxLogo from '../assets/jx-logo.png';

export default function SplashScreen({ onFinish }) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }

    Animated.timing(opacity, {
      toValue: 1,
      duration: 450,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false
    }).start();

    const timer = setTimeout(() => {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.scrollTo(0, 0);
      }
      if (typeof onFinish === 'function') {
        onFinish();
      }
    }, 3500);

    return () => clearTimeout(timer);
  }, [onFinish, opacity]);

  return (
    <Animated.View
      style={[
        styles.container,
        { opacity },
        Platform.OS === 'web' && {
          height: '100dvh',
          maxHeight: '100dvh',
          minHeight: '100dvh',
          overflow: 'hidden',
          touchAction: 'none'
        }
      ]}
    >
      <View style={styles.center}>
        <Image
          source={jxLogo}
          style={[
            styles.logo,
            Platform.OS === 'web' && { mixBlendMode: 'multiply' }
          ]}
          resizeMode="contain"
        />
      </View>

      <View style={styles.footer}>
        <Text style={styles.fromText}>from</Text>
        <Text style={styles.brandText}>JOREX</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 56,
    paddingBottom: 28,
    overflow: 'hidden'
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  logo: {
    width: 84,
    height: 84,
    tintColor: '#111111'
  },
  footer: {
    alignItems: 'center'
  },
  fromText: {
    fontSize: 12,
    color: '#8E95A2',
    fontWeight: '400',
    marginBottom: 2
  },
  brandText: {
    fontSize: 13,
    color: '#111111',
    fontWeight: '700',
    letterSpacing: 2.5
  }
});
