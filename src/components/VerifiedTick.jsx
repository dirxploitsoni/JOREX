import React from 'react';
import { Image, Platform } from 'react-native';

// Apni selected tick image yahan set karein (e.g. ../assets/verified-tick.png)
import defaultTickImage from '../../assets/verified-tick.png';

export default function VerifiedTick({
  verified,
  size = 15,
  source = defaultTickImage,
  style
}) {
  if (!verified) return null;

  return (
    <Image
      source={source}
      resizeMode="contain"
      accessibilityLabel="Verified user"
      style={[
        {
          width: size,
          height: size,
          marginLeft: 5,
          flexShrink: 0
        },
        Platform.OS === 'web' && {
          display: 'inline-block',
          verticalAlign: 'middle'
        },
        style
      ]}
    />
  );
}
