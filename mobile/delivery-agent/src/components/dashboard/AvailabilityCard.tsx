import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

interface AvailabilityCardProps {
  isOnline: boolean;
  isActive?: boolean;
  isUpdating?: boolean;
  errorMessage?: string | null;
  onToggle: (nextValue: boolean) => void;
}

export function AvailabilityCard({
  isOnline,
  isActive = true,
  isUpdating = false,
  errorMessage = null,
  onToggle,
}: AvailabilityCardProps) {
  const isDisabled = isUpdating || !isActive;

  return (
    <View style={[styles.card, isOnline ? styles.cardOnline : styles.cardOffline]}>
      <View style={styles.mainRow}>
        <View style={styles.leftContent}>
          <View style={[styles.dotHalo, isOnline ? styles.dotHaloOnline : styles.dotHaloOffline]}>
            <View style={[styles.dotCore, isOnline ? styles.dotCoreOnline : styles.dotCoreOffline]} />
          </View>

          <View style={styles.textGroup}>
            <Text style={styles.title}>{isOnline ? "You're Online" : "You're Offline"}</Text>
            <Text style={styles.subtitle}>
              {!isActive
                ? 'Account inactive — contact your Shop Admin'
                : isOnline
                ? 'Receiving pickup & delivery offers'
                : 'Go online to receive offers'}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => onToggle(!isOnline)}
          disabled={isDisabled}
          hitSlop={8}
          accessibilityRole="switch"
          accessibilityState={{ checked: isOnline, disabled: isDisabled }}
          accessibilityLabel={isOnline ? 'Availability switch, currently online' : 'Availability switch, currently offline'}
          style={({ pressed }) => [
            styles.switchTrack,
            isOnline ? styles.switchTrackOn : styles.switchTrackOff,
            isDisabled && styles.switchDisabled,
            pressed && !isDisabled && styles.switchPressed,
          ]}>
          {isUpdating ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <View style={[styles.switchThumb, isOnline ? styles.switchThumbOn : styles.switchThumbOff]} />
          )}
        </Pressable>
      </View>

      {errorMessage ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardOnline: {
    backgroundColor: '#EFFAF3',
    borderColor: '#CBEFD8',
  },
  cardOffline: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  leftContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dotHalo: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotHaloOnline: {
    backgroundColor: '#DCFCE7',
  },
  dotHaloOffline: {
    backgroundColor: '#F1F5F9',
  },
  dotCore: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
  },
  dotCoreOnline: {
    backgroundColor: '#16A34A',
  },
  dotCoreOffline: {
    backgroundColor: '#94A3B8',
  },
  textGroup: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  subtitle: {
    fontSize: 11.5,
    lineHeight: 15,
    color: '#475569',
    marginTop: 2,
    includeFontPadding: false,
  },
  switchTrack: {
    width: 52,
    height: 30,
    borderRadius: 15,
    paddingHorizontal: 3,
    justifyContent: 'center',
  },
  switchTrackOn: {
    backgroundColor: '#16A34A',
    alignItems: 'flex-end',
  },
  switchTrackOff: {
    backgroundColor: '#CBD5E1',
    alignItems: 'flex-start',
  },
  switchDisabled: {
    opacity: 0.65,
  },
  switchPressed: {
    opacity: 0.9,
  },
  switchThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 2,
    elevation: 2,
  },
  switchThumbOn: {
    alignSelf: 'flex-end',
  },
  switchThumbOff: {
    alignSelf: 'flex-start',
  },
  errorText: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 16,
    color: '#DC2626',
    fontWeight: '500',
    includeFontPadding: false,
  },
});

