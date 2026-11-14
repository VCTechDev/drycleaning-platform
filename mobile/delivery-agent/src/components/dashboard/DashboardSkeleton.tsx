import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';

function SkeletonMetricCard({ opacity }: { opacity: Animated.Value }) {
  return (
    <View style={styles.metricCard}>
      <Animated.View style={[styles.metricIconBox, { opacity }]} />
      <View style={styles.metricTextCol}>
        <Animated.View style={[styles.lineMed, { opacity }]} />
        <Animated.View style={[styles.lineShort, { opacity }]} />
      </View>
    </View>
  );
}

function SkeletonTaskCard({ opacity }: { opacity: Animated.Value }) {
  return (
    <View style={styles.largeCard}>
      <Animated.View style={[styles.cardHeaderBar, { opacity }]} />
      <View style={styles.cardInnerRow}>
        <Animated.View style={[styles.squareThumb, { opacity }]} />
        <View style={styles.cardLinesCol}>
          <Animated.View style={[styles.lineLong, { opacity }]} />
          <Animated.View style={[styles.lineMed, { opacity }]} />
          <Animated.View style={[styles.lineShort, { opacity }]} />
        </View>
        <Animated.View style={[styles.rightPill, { opacity }]} />
      </View>
      <Animated.View style={[styles.bottomBar, { opacity }]} />
    </View>
  );
}

export function DashboardSkeleton() {
  const [pulseOpacity] = useState(() => new Animated.Value(0.65));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseOpacity, {
          toValue: 1,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pulseOpacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [pulseOpacity]);

  return (
    <View style={styles.container} accessibilityLabel="Loading dashboard">
      {/* Availability Card Skeleton */}
      <View style={styles.availabilityCard}>
        <View style={styles.availabilityLeft}>
          <Animated.View style={[styles.circleAvatar, { opacity: pulseOpacity }]} />
          <View style={styles.availabilityLines}>
            <Animated.View style={[styles.lineLong, { opacity: pulseOpacity }]} />
            <Animated.View style={[styles.lineMed, { opacity: pulseOpacity }]} />
          </View>
        </View>
        <Animated.View style={[styles.switchPill, { opacity: pulseOpacity }]} />
      </View>

      {/* 2x2 Metrics Skeleton */}
      <View style={styles.grid}>
        <View style={styles.row}>
          <SkeletonMetricCard opacity={pulseOpacity} />
          <SkeletonMetricCard opacity={pulseOpacity} />
        </View>
        <View style={styles.row}>
          <SkeletonMetricCard opacity={pulseOpacity} />
          <SkeletonMetricCard opacity={pulseOpacity} />
        </View>
      </View>

      {/* Current Task Skeleton */}
      <SkeletonTaskCard opacity={pulseOpacity} />

      {/* Pending Offers Skeleton */}
      <SkeletonTaskCard opacity={pulseOpacity} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 14,
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  availabilityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  availabilityLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginRight: 12,
  },
  circleAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#DCE5F2',
  },
  availabilityLines: {
    flex: 1,
    gap: 7,
  },
  switchPill: {
    width: 50,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#DCE5F2',
  },
  grid: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  metricCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 14,
    gap: 12,
  },
  metricIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#DCE5F2',
  },
  metricTextCol: {
    flex: 1,
    gap: 7,
  },
  largeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 16,
    gap: 14,
  },
  cardHeaderBar: {
    width: '38%',
    height: 14,
    borderRadius: 7,
    backgroundColor: '#DCE5F2',
  },
  cardInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  squareThumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#DCE5F2',
  },
  cardLinesCol: {
    flex: 1,
    gap: 7,
  },
  rightPill: {
    width: 56,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#DCE5F2',
  },
  bottomBar: {
    width: '100%',
    height: 24,
    borderRadius: 8,
    backgroundColor: '#E5ECF6',
  },
  lineLong: {
    width: '82%',
    height: 11,
    borderRadius: 6,
    backgroundColor: '#DCE5F2',
  },
  lineMed: {
    width: '62%',
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E5ECF6',
  },
  lineShort: {
    width: '44%',
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#E5ECF6',
  },
});
