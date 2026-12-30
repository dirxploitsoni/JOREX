import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  PanResponder,
  Animated,
  Easing,
  Platform
} from 'react-native';

import slideOneImg from '../assets/1.png';
import slideTwoImg from '../assets/2.png';
import slideThreeImg from '../assets/3.png';

const SLIDES = [
  {
    id: 'direct',
    headline: 'Talk without the noise.',
    quote: '“Instant 1-on-1 conversations, synced in real time.”',
    image: slideOneImg
  },
  {
    id: 'groups',
    headline: 'Your circle, one space.',
    quote: '“Built for teams, study squads, and everyday groups.”',
    image: slideTwoImg
  },
  {
    id: 'clarity',
    headline: 'Pure focus. Zero clutter.',
    quote: '“Minimal design crafted for fast, effortless messaging.”',
    image: slideThreeImg
  }
];

function SlideToAuth({ onUnlock }) {
  const unlockedRef = useRef(false);
  const trackWidthRef = useRef(300);

  const thumbSize = 48;
  const padding = 4;
  const translateX = useRef(new Animated.Value(0)).current;

  const getMaxSlide = () =>
    Math.max(60, trackWidthRef.current - thumbSize - padding * 2);

  const finishOrReset = (dx) => {
    if (unlockedRef.current) return;
    const max = getMaxSlide();
    const clamped = Math.max(0, Math.min(dx, max));

    if (clamped >= max * 0.92) {
      unlockedRef.current = true;
      Animated.timing(translateX, {
        toValue: max,
        duration: 140,
        useNativeDriver: false
      }).start(() => {
        if (typeof onUnlock === 'function') {
          onUnlock();
        }
      });
    } else {
      Animated.spring(translateX, {
        toValue: 0,
        friction: 7,
        tension: 65,
        useNativeDriver: false
      }).start();
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !unlockedRef.current,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        !unlockedRef.current && Math.abs(gestureState.dx) > 3,
      onPanResponderMove: (_, gestureState) => {
        if (unlockedRef.current) return;
        const max = getMaxSlide();
        const clamped = Math.max(0, Math.min(gestureState.dx, max));
        translateX.setValue(clamped);
      },
      onPanResponderRelease: (_, gestureState) => {
        finishOrReset(gestureState.dx);
      },
      onPanResponderTerminate: (_, gestureState) => {
        finishOrReset(gestureState.dx);
      }
    })
  ).current;

  return (
    <View
      style={[
        styles.sliderTrack,
        Platform.OS === 'web' && { touchAction: 'pan-x' }
      ]}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) {
          trackWidthRef.current = w;
        }
      }}
    >
      <Text style={styles.sliderHint} numberOfLines={1}>
        Slide all the way to continue  →
      </Text>

      <Animated.View
        {...panResponder.panHandlers}
        style={[
          styles.sliderThumb,
          {
            width: thumbSize,
            height: thumbSize,
            transform: [{ translateX }]
          }
        ]}
      >
        <Text style={styles.thumbArrow}>→</Text>
      </Animated.View>
    </View>
  );
}

export default function OnboardingScreen({ onComplete }) {
  const [index, setIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const current = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
  }, []);

  useEffect(() => {
    fadeAnim.setValue(0.25);
    scaleAnim.setValue(0.985);

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false
      })
    ]).start();
  }, [index, fadeAnim, scaleAnim]);

  const goToSlide = (nextIdx) => {
    if (nextIdx === index || nextIdx < 0 || nextIdx >= SLIDES.length) return;
    setIndex(nextIdx);
  };

  const handleNext = () => {
    setIndex((prev) => (prev < SLIDES.length - 1 ? prev + 1 : prev));
  };

  const handleSkip = () => {
    if (typeof onComplete === 'function') {
      onComplete();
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
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.brandText}>JX</Text>
        <TouchableOpacity
          onPress={handleSkip}
          style={styles.skipBtn}
          activeOpacity={0.75}
        >
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      {/* Clipped Stage */}
      <View style={styles.stageClip}>
        <Animated.View
          style={[
            styles.stage,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }]
            }
          ]}
        >
          <View style={styles.imageSection}>
            <Image
              source={current.image}
              style={[
                styles.vectorImage,
                Platform.OS === 'web' && {
                  filter: 'invert(1)'
                }
              ]}
              resizeMode="contain"
            />
          </View>

          <View style={styles.quoteSection}>
            <Text style={styles.headline}>{current.headline}</Text>
            <Text style={styles.quote}>{current.quote}</Text>
          </View>
        </Animated.View>
      </View>

      {/* Bottom Dots + Next / Full-Slide Auth Slider */}
      <View style={styles.footer}>
        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <TouchableOpacity
              key={i}
              onPress={() => goToSlide(i)}
              style={[styles.dot, i === index && styles.activeDot]}
            />
          ))}
        </View>

        {!isLast ? (
          <TouchableOpacity
            style={styles.nextBtn}
            onPress={handleNext}
            activeOpacity={0.85}
            accessibilityRole="button"
          >
            <Text style={styles.nextBtnText}>Next</Text>
          </TouchableOpacity>
        ) : (
          <SlideToAuth onUnlock={onComplete} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 22,
    overflow: 'hidden'
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexShrink: 0,
    zIndex: 2
  },
  brandText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111111',
    letterSpacing: 2.5
  },
  skipBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FAFAFA'
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151'
  },
  stageClip: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'center'
  },
  stage: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 4
  },
  imageSection: {
    width: '100%',
    height: 250,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16
  },
  vectorImage: {
    width: '100%',
    maxWidth: 340,
    height: 245
  },
  quoteSection: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 8,
    flexShrink: 0
  },
  headline: {
    fontSize: 26,
    fontWeight: '700',
    color: '#111111',
    textAlign: 'center',
    letterSpacing: -0.6,
    marginBottom: 8
  },
  quote: {
    fontSize: 15,
    lineHeight: 22,
    color: '#52525B',
    textAlign: 'center',
    fontWeight: '400',
    maxWidth: 340
  },
  footer: {
    width: '100%',
    gap: 14,
    flexShrink: 0,
    zIndex: 2
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D4D4D8'
  },
  activeDot: {
    width: 26,
    backgroundColor: '#111111'
  },
  nextBtn: {
    backgroundColor: '#111111',
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer'
  },
  nextBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3
  },
  sliderTrack: {
    height: 54,
    borderRadius: 14,
    backgroundColor: '#111111',
    justifyContent: 'center',
    padding: 4,
    position: 'relative',
    overflow: 'hidden',
    userSelect: 'none'
  },
  sliderHint: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    paddingLeft: 48,
    paddingRight: 12
  },
  sliderThumb: {
    position: 'absolute',
    left: 4,
    top: 4,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    cursor: 'grab'
  },
  thumbArrow: {
    color: '#111111',
    fontSize: 19,
    fontWeight: '800'
  }
});
