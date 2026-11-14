import { StyleSheet, View } from 'react-native';

interface IconProps {
  color?: string;
  active?: boolean;
}

export function BellIcon({ color = '#1E293B', hasAlert = false }: IconProps & { hasAlert?: boolean }) {
  return (
    <View style={styles.iconBox24} accessible={false}>
      <View style={[styles.bellKnob, { backgroundColor: color }]} />
      <View style={[styles.bellBody, { borderColor: color }]} />
      <View style={[styles.bellRim, { backgroundColor: color }]} />
      <View style={[styles.bellClapper, { backgroundColor: color }]} />
      {hasAlert ? <View style={styles.bellAlertDot} /> : null}
    </View>
  );
}

export function ClipboardCheckIcon({ color = '#2563EB' }: IconProps) {
  return (
    <View style={styles.iconBox20} accessible={false}>
      <View style={[styles.clipTop, { borderColor: color }]} />
      <View style={[styles.clipBoard, { borderColor: color }]}>
        <View style={[styles.clipLineLong, { backgroundColor: color }]} />
        <View style={[styles.clipLineShort, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function BoltIcon({ color = '#F59E0B' }: IconProps) {
  return (
    <View style={styles.iconBox20} accessible={false}>
      <View style={[styles.boltUpper, { borderBottomColor: color }]} />
      <View style={[styles.boltLower, { borderTopColor: color }]} />
    </View>
  );
}

export function CheckCircleIcon({ color = '#22C55E' }: IconProps) {
  return (
    <View style={[styles.checkCircle, { backgroundColor: color }]} accessible={false}>
      <View style={styles.checkMarkShort} />
      <View style={styles.checkMarkLong} />
    </View>
  );
}

export function HourglassIcon({ color = '#EA580C' }: IconProps) {
  return (
    <View style={styles.iconBox20} accessible={false}>
      <View style={[styles.hgCap, { backgroundColor: color }]} />
      <View style={[styles.hgTopBulb, { borderTopColor: color }]} />
      <View style={[styles.hgBottomBulb, { borderBottomColor: color }]} />
      <View style={[styles.hgCapBottom, { backgroundColor: color }]} />
    </View>
  );
}

export function CubeIcon({ color = '#2563EB' }: IconProps) {
  return (
    <View style={styles.iconBox20} accessible={false}>
      <View style={[styles.cubeOutline, { borderColor: color }]}>
        <View style={[styles.cubeRoofDivider, { backgroundColor: color }]} />
        <View style={[styles.cubeCenterSpine, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

export function DeliveryTruckBoxIcon({ color = '#2563EB' }: IconProps) {
  return (
    <View style={styles.iconBox22} accessible={false}>
      <View style={[styles.truckCabOutline, { borderColor: color }]}>
        <View style={[styles.truckDivider, { backgroundColor: color }]} />
      </View>
      <View style={[styles.truckWheelLeft, { borderColor: color }]} />
      <View style={[styles.truckWheelRight, { borderColor: color }]} />
    </View>
  );
}

export function ShoppingBagIcon({ color = '#1E293B' }: IconProps) {
  return (
    <View style={styles.iconBox20} accessible={false}>
      <View style={[styles.bagHandle, { borderColor: color }]} />
      <View style={[styles.bagBody, { borderColor: color }]} />
    </View>
  );
}

export function PinIcon({ color = '#64748B' }: IconProps) {
  return (
    <View style={styles.iconBox14} accessible={false}>
      <View style={[styles.pinHead, { borderColor: color }]}>
        <View style={[styles.pinCenterDot, { backgroundColor: color }]} />
      </View>
      <View style={[styles.pinTip, { borderTopColor: color }]} />
    </View>
  );
}

export function ClockIcon({ color = '#EA580C', size = 14 }: IconProps & { size?: number }) {
  const isLarger = size >= 20;
  return (
    <View style={isLarger ? styles.iconBox22 : styles.iconBox14} accessible={false}>
      <View
        style={[
          isLarger ? styles.clockRingLarge : styles.clockRingSmall,
          { borderColor: color },
        ]}>
        <View
          style={[
            isLarger ? styles.clockHandVertLarge : styles.clockHandVertSmall,
            { backgroundColor: color },
          ]}
        />
        <View
          style={[
            isLarger ? styles.clockHandHorzLarge : styles.clockHandHorzSmall,
            { backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

export function ChevronRightIcon({ color = '#FFFFFF' }: IconProps) {
  return (
    <View style={styles.iconBox14} accessible={false}>
      <View style={[styles.chevTop, { backgroundColor: color }]} />
      <View style={[styles.chevBottom, { backgroundColor: color }]} />
    </View>
  );
}

export function PowerIcon({ color = '#FFFFFF' }: IconProps) {
  return (
    <View style={styles.iconBox20} accessible={false}>
      <View style={[styles.powerRing, { borderColor: color, borderTopColor: 'transparent' }]} />
      <View style={[styles.powerStem, { backgroundColor: color }]} />
    </View>
  );
}

export function HomeIcon({ active = false }: IconProps) {
  const color = active ? '#2563EB' : '#64748B';
  return (
    <View style={styles.iconBox22} accessible={false}>
      <View style={[styles.homeRoofTriangle, { borderBottomColor: color }]} />
      <View
        style={[
          styles.homeHouseBody,
          active
            ? { backgroundColor: color, borderColor: color }
            : { borderColor: color, backgroundColor: 'transparent' },
        ]}>
        <View
          style={[
            styles.homeDoor,
            { backgroundColor: active ? '#FFFFFF' : 'transparent', borderColor: color },
          ]}
        />
      </View>
    </View>
  );
}

export function UserOutlineIcon({ active = false }: IconProps) {
  const color = active ? '#2563EB' : '#64748B';
  return (
    <View style={styles.iconBox22} accessible={false}>
      <View style={[styles.navUserHead, { borderColor: color }]} />
      <View style={[styles.navUserShoulders, { borderColor: color }]} />
    </View>
  );
}

export function OpenBoxEmptyIcon() {
  return (
    <View style={styles.emptyIcon48} accessible={false}>
      <View style={styles.sparkleRow}>
        <View style={[styles.sparkleBar, styles.sparkleLeft]} />
        <View style={styles.sparkleBar} />
        <View style={[styles.sparkleBar, styles.sparkleRight]} />
      </View>
      <View style={styles.openBoxFlapRow}>
        <View style={styles.openBoxFlapLeft} />
        <View style={styles.openBoxFlapRight} />
      </View>
      <View style={styles.openBoxBase}>
        <View style={styles.openBoxCenterSeam} />
      </View>
    </View>
  );
}

export function ClipboardEmptyIcon() {
  return (
    <View style={styles.emptyIcon48} accessible={false}>
      <View style={styles.emptyClipTop} />
      <View style={styles.emptyClipBoard}>
        <View style={styles.emptyClipRow}>
          <View style={styles.emptyClipDot} />
          <View style={styles.emptyClipLineLong} />
        </View>
        <View style={styles.emptyClipRow}>
          <View style={styles.emptyClipDot} />
          <View style={styles.emptyClipLineMed} />
        </View>
        <View style={styles.emptyClipRow}>
          <View style={styles.emptyClipDot} />
          <View style={styles.emptyClipLineShort} />
        </View>
      </View>
    </View>
  );
}

export function WifiErrorIcon() {
  return (
    <View style={styles.wifiBadgeCircle} accessible={false}>
      <View style={styles.wifiArcOuter} />
      <View style={styles.wifiArcMiddle} />
      <View style={styles.wifiCenterDot} />
      <View style={styles.wifiAlertBadge}>
        <View style={styles.wifiAlertStem} />
        <View style={styles.wifiAlertPoint} />
      </View>
    </View>
  );
}

export function RefreshIcon({ color = '#2563EB' }: IconProps) {
  return (
    <View style={styles.iconBox16} accessible={false}>
      <View style={[styles.refreshCircle, { borderColor: color }]} />
      <View style={[styles.refreshArrowHead, { borderLeftColor: color }]} />
    </View>
  );
}

export function OfflineScooterIllustration() {
  return (
    <View style={styles.illustrationCanvas} accessible={false}>
      <View style={styles.illustrationHalo} />

      {/* Soft city skyline silhouettes */}
      <View style={styles.skylineRow}>
        <View style={[styles.skyBuilding, { height: 42, width: 22 }]} />
        <View style={[styles.skyBuilding, { height: 58, width: 26 }]} />
        <View style={[styles.skyBuilding, { height: 34, width: 20 }]} />
        <View style={[styles.skyBuilding, { height: 50, width: 24 }]} />
        <View style={[styles.skyBuilding, { height: 38, width: 20 }]} />
      </View>

      {/* Blue map pin badge at top-right */}
      <View style={styles.illusPinBadge}>
        <View style={styles.illusPinInnerDot} />
        <View style={styles.illusPinTail} />
      </View>

      {/* Delivery rider & scooter silhouette */}
      <View style={styles.scooterAssembly}>
        {/* Delivery parcel box */}
        <View style={styles.scooterBox}>
          <View style={styles.scooterBoxTape} />
        </View>

        {/* Rider torso & helmet */}
        <View style={styles.riderGroup}>
          <View style={styles.riderHelmet}>
            <View style={styles.riderVisor} />
          </View>
          <View style={styles.riderJacket} />
          <View style={styles.riderArm} />
        </View>

        {/* Scooter frame */}
        <View style={styles.scooterDeck} />
        <View style={styles.scooterStem}>
          <View style={styles.scooterHandlebar} />
          <View style={styles.scooterHeadlamp} />
        </View>
        <View style={styles.scooterFrontFender} />

        {/* Wheels */}
        <View style={[styles.scooterWheel, styles.scooterWheelRear]}>
          <View style={styles.scooterWheelHub} />
        </View>
        <View style={[styles.scooterWheel, styles.scooterWheelFront]}>
          <View style={styles.scooterWheelHub} />
        </View>
      </View>

      <View style={styles.roadShadow} />
    </View>
  );
}

const styles = StyleSheet.create({
  iconBox14: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox16: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox20: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox22: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBox24: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Bell Icon
  bellKnob: {
    width: 4,
    height: 2.5,
    borderRadius: 1.5,
    marginBottom: -1,
  },
  bellBody: {
    width: 13,
    height: 12,
    borderWidth: 1.8,
    borderBottomWidth: 0,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
  },
  bellRim: {
    width: 17,
    height: 2,
    borderRadius: 1,
  },
  bellClapper: {
    width: 4.5,
    height: 2.5,
    borderBottomLeftRadius: 2.5,
    borderBottomRightRadius: 2.5,
    marginTop: 1,
  },
  bellAlertDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },

  // Clipboard Icon
  clipTop: {
    width: 8,
    height: 3.5,
    borderWidth: 1.6,
    borderRadius: 1.5,
    backgroundColor: '#FFFFFF',
    zIndex: 2,
    marginBottom: -2,
  },
  clipBoard: {
    width: 14,
    height: 15,
    borderWidth: 1.6,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.5,
    paddingTop: 2,
  },
  clipLineLong: {
    width: 8,
    height: 1.5,
    borderRadius: 1,
  },
  clipLineShort: {
    width: 6,
    height: 1.5,
    borderRadius: 1,
  },

  // Bolt Icon
  boltUpper: {
    width: 0,
    height: 0,
    borderLeftWidth: 4.5,
    borderRightWidth: 1.5,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{ translateX: -1 }, { translateY: 1 }],
  },
  boltLower: {
    width: 0,
    height: 0,
    borderLeftWidth: 1.5,
    borderRightWidth: 4.5,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    transform: [{ translateX: 1 }, { translateY: -1 }],
  },

  // Check Circle Icon
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMarkShort: {
    position: 'absolute',
    left: 6,
    bottom: 8,
    width: 4.5,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
  checkMarkLong: {
    position: 'absolute',
    left: 8,
    bottom: 9.5,
    width: 8.5,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
    transform: [{ rotate: '-45deg' }],
  },

  // Hourglass Icon
  hgCap: {
    width: 12,
    height: 2,
    borderRadius: 1,
    marginBottom: 1,
  },
  hgTopBulb: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 6.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  hgBottomBulb: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 6.5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
  hgCapBottom: {
    width: 12,
    height: 2,
    borderRadius: 1,
    marginTop: 1,
  },

  // Cube Icon
  cubeOutline: {
    width: 15,
    height: 15,
    borderWidth: 1.6,
    borderRadius: 3,
    alignItems: 'center',
  },
  cubeRoofDivider: {
    width: '100%',
    height: 1.5,
    marginTop: 4.5,
  },
  cubeCenterSpine: {
    width: 1.5,
    height: 7,
  },

  // Truck / Task Icon
  truckCabOutline: {
    width: 16,
    height: 12,
    borderWidth: 1.6,
    borderRadius: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  truckDivider: {
    width: 1.5,
    height: 10,
    marginLeft: 4,
  },
  truckWheelLeft: {
    position: 'absolute',
    bottom: 2,
    left: 4.5,
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    borderWidth: 1.5,
    backgroundColor: '#EFF6FF',
  },
  truckWheelRight: {
    position: 'absolute',
    bottom: 2,
    right: 4,
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    borderWidth: 1.5,
    backgroundColor: '#EFF6FF',
  },

  // Shopping Bag Icon
  bagHandle: {
    width: 8,
    height: 5,
    borderWidth: 1.6,
    borderBottomWidth: 0,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    marginBottom: -1,
  },
  bagBody: {
    width: 14,
    height: 12,
    borderWidth: 1.6,
    borderRadius: 2.5,
  },

  // Location Pin Icon
  pinHead: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinCenterDot: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
  },
  pinTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 3,
    borderRightWidth: 3,
    borderTopWidth: 4,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },

  // Clock Icon
  clockRingSmall: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockHandVertSmall: {
    position: 'absolute',
    top: 2.5,
    width: 1.3,
    height: 3.5,
    borderRadius: 0.7,
  },
  clockHandHorzSmall: {
    position: 'absolute',
    right: 2.5,
    width: 3,
    height: 1.3,
    borderRadius: 0.7,
  },
  clockRingLarge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockHandVertLarge: {
    position: 'absolute',
    top: 4,
    width: 1.6,
    height: 5,
    borderRadius: 0.8,
  },
  clockHandHorzLarge: {
    position: 'absolute',
    right: 4,
    width: 4,
    height: 1.6,
    borderRadius: 0.8,
  },

  // Chevron Right
  chevTop: {
    width: 6,
    height: 1.8,
    borderRadius: 0.9,
    transform: [{ translateY: -1.5 }, { rotate: '45deg' }],
  },
  chevBottom: {
    width: 6,
    height: 1.8,
    borderRadius: 0.9,
    transform: [{ translateY: 1.5 }, { rotate: '-45deg' }],
  },

  // Power Icon
  powerRing: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    borderWidth: 2,
    marginTop: 2,
  },
  powerStem: {
    position: 'absolute',
    top: 2,
    width: 2,
    height: 8,
    borderRadius: 1,
  },

  // Bottom Nav Home Icon
  homeRoofTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  homeHouseBody: {
    width: 15,
    height: 11,
    borderWidth: 1.7,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  homeDoor: {
    width: 5,
    height: 6,
    borderWidth: 1.3,
    borderBottomWidth: 0,
    borderTopLeftRadius: 1.5,
    borderTopRightRadius: 1.5,
  },

  // Bottom Nav User Icon
  navUserHead: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.7,
    marginBottom: 2,
  },
  navUserShoulders: {
    width: 15,
    height: 7.5,
    borderWidth: 1.7,
    borderBottomWidth: 0,
    borderTopLeftRadius: 7.5,
    borderTopRightRadius: 7.5,
  },

  // Empty State Icons
  emptyIcon48: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 2,
  },
  sparkleBar: {
    width: 2,
    height: 6,
    borderRadius: 1,
    backgroundColor: '#64748B',
  },
  sparkleLeft: {
    transform: [{ rotate: '-20deg' }, { translateY: 2 }],
  },
  sparkleRight: {
    transform: [{ rotate: '20deg' }, { translateY: 2 }],
  },
  openBoxFlapRow: {
    flexDirection: 'row',
    width: 34,
    justifyContent: 'space-between',
    marginBottom: -1,
  },
  openBoxFlapLeft: {
    width: 15,
    height: 8,
    borderWidth: 1.8,
    borderColor: '#64748B',
    backgroundColor: '#F8FAFC',
    transform: [{ skewY: '12deg' }],
  },
  openBoxFlapRight: {
    width: 15,
    height: 8,
    borderWidth: 1.8,
    borderColor: '#64748B',
    backgroundColor: '#F8FAFC',
    transform: [{ skewY: '-12deg' }],
  },
  openBoxBase: {
    width: 30,
    height: 18,
    borderWidth: 1.8,
    borderColor: '#64748B',
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  openBoxCenterSeam: {
    width: 1.8,
    height: '100%',
    backgroundColor: '#94A3B8',
  },
  emptyClipTop: {
    width: 14,
    height: 6,
    borderWidth: 2,
    borderColor: '#64748B',
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
    zIndex: 2,
    marginBottom: -3,
  },
  emptyClipBoard: {
    width: 28,
    height: 34,
    borderWidth: 2,
    borderColor: '#64748B',
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
    paddingTop: 8,
    paddingHorizontal: 5,
    gap: 5,
  },
  emptyClipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  emptyClipDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 1.75,
    backgroundColor: '#94A3B8',
  },
  emptyClipLineLong: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#94A3B8',
  },
  emptyClipLineMed: {
    width: 11,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#94A3B8',
  },
  emptyClipLineShort: {
    width: 9,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#94A3B8',
  },

  // Wifi Error Badge
  wifiBadgeCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wifiArcOuter: {
    width: 32,
    height: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 3,
    borderBottomWidth: 0,
    borderColor: '#EF4444',
    marginBottom: -4,
  },
  wifiArcMiddle: {
    width: 20,
    height: 10,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderWidth: 3,
    borderBottomWidth: 0,
    borderColor: '#EF4444',
    marginBottom: 2,
  },
  wifiCenterDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#EF4444',
  },
  wifiAlertBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#DC2626',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wifiAlertStem: {
    width: 2,
    height: 5,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
    marginBottom: 1.5,
  },
  wifiAlertPoint: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },

  // Refresh Icon
  refreshCircle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.7,
    borderRightColor: 'transparent',
  },
  refreshArrowHead: {
    position: 'absolute',
    top: 1.5,
    right: 2.5,
    width: 0,
    height: 0,
    borderTopWidth: 3,
    borderBottomWidth: 3,
    borderLeftWidth: 4,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    transform: [{ rotate: '45deg' }],
  },

  // Offline Scooter Illustration
  illustrationCanvas: {
    width: 180,
    height: 132,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 16,
  },
  illustrationHalo: {
    position: 'absolute',
    top: 4,
    width: 126,
    height: 112,
    borderRadius: 60,
    backgroundColor: '#E8F1FF',
  },
  skylineRow: {
    position: 'absolute',
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    opacity: 0.7,
  },
  skyBuilding: {
    backgroundColor: '#CBDDFB',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  illusPinBadge: {
    position: 'absolute',
    top: 4,
    right: 26,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  illusPinInnerDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#FFFFFF',
  },
  illusPinTail: {
    position: 'absolute',
    bottom: -5,
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#2563EB',
  },
  scooterAssembly: {
    width: 106,
    height: 76,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 6,
  },
  scooterBox: {
    position: 'absolute',
    left: 10,
    bottom: 28,
    width: 24,
    height: 22,
    borderRadius: 4,
    backgroundColor: '#3B82F6',
    borderWidth: 1.5,
    borderColor: '#1D4ED8',
    alignItems: 'center',
  },
  scooterBoxTape: {
    width: 8,
    height: 5,
    backgroundColor: '#93C5FD',
  },
  riderGroup: {
    position: 'absolute',
    left: 38,
    bottom: 28,
    alignItems: 'center',
  },
  riderHelmet: {
    width: 16,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#1D4ED8',
    marginBottom: 2,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  riderVisor: {
    width: 7,
    height: 5,
    borderRadius: 2,
    backgroundColor: '#BFDBFE',
    marginRight: -1,
  },
  riderJacket: {
    width: 18,
    height: 22,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 4,
    backgroundColor: '#2563EB',
  },
  riderArm: {
    position: 'absolute',
    top: 20,
    right: -12,
    width: 16,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#1E40AF',
    transform: [{ rotate: '12deg' }],
  },
  scooterDeck: {
    position: 'absolute',
    left: 20,
    bottom: 14,
    width: 54,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#1D4ED8',
  },
  scooterStem: {
    position: 'absolute',
    right: 22,
    bottom: 18,
    width: 8,
    height: 36,
    borderRadius: 4,
    backgroundColor: '#2563EB',
    transform: [{ rotate: '-14deg' }],
  },
  scooterHandlebar: {
    position: 'absolute',
    top: -2,
    left: -5,
    width: 14,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#0F172A',
  },
  scooterHeadlamp: {
    position: 'absolute',
    top: 6,
    right: -4,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FEF08A',
  },
  scooterFrontFender: {
    position: 'absolute',
    right: 12,
    bottom: 14,
    width: 24,
    height: 10,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: '#3B82F6',
  },
  scooterWheel: {
    position: 'absolute',
    bottom: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scooterWheelRear: {
    left: 16,
  },
  scooterWheelFront: {
    right: 14,
  },
  scooterWheelHub: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#E2E8F0',
  },
  roadShadow: {
    width: 116,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#DBEAFE',
  },
});

