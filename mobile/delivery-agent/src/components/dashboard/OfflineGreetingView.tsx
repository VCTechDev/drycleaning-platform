import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { OfflineScooterIllustration, PowerIcon } from './DashboardIcons';

interface OfflineGreetingViewProps {
  showWelcomeGreeting?: boolean;
  isActive?: boolean;
  isUpdating?: boolean;
  errorMessage?: string | null;
  onGoOnline: () => void;
}

export function OfflineGreetingView({
  showWelcomeGreeting = true,
  isActive = true,
  isUpdating = false,
  errorMessage = null,
  onGoOnline,
}: OfflineGreetingViewProps) {
  const isDisabled = isUpdating || !isActive;

  return (
    <View style={styles.container}>
      <OfflineScooterIllustration />

      {showWelcomeGreeting ? (
        <Text style={styles.welcomeHeading}>Welcome Back! {'\u{1F44B}'}</Text>
      ) : null}

      <Text style={styles.statusLine}>
        You are currently <Text style={styles.statusBold}>Offline.</Text>
      </Text>

      <Text style={styles.instructionText}>
        {'Go Online to receive\npickup and delivery offers.'}
      </Text>

      {!isActive ? (
        <View style={styles.inactiveNotice}>
          <Text style={styles.inactiveNoticeText}>
            Your agent profile is inactive. Contact your Shop Administrator to restore access.
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={onGoOnline}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel="Go Online"
        style={({ pressed }) => [
          styles.goOnlineButton,
          pressed && !isDisabled && styles.goOnlineButtonPressed,
          isDisabled && styles.goOnlineButtonDisabled,
        ]}>
        {isUpdating ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <PowerIcon color="#FFFFFF" />
        )}
        <Text style={styles.goOnlineText}>
          {isUpdating ? 'Going Online...' : 'Go Online'}
        </Text>
      </Pressable>

      {errorMessage ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  welcomeHeading: {
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 10,
    includeFontPadding: false,
  },
  statusLine: {
    fontSize: 15,
    lineHeight: 21,
    color: '#1E293B',
    textAlign: 'center',
    marginBottom: 6,
    includeFontPadding: false,
  },
  statusBold: {
    fontWeight: '700',
    color: '#0F172A',
  },
  instructionText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 28,
    includeFontPadding: false,
  },
  inactiveNotice: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
    width: '100%',
  },
  inactiveNoticeText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#B91C1C',
    textAlign: 'center',
    includeFontPadding: false,
  },
  goOnlineButton: {
    width: '100%',
    maxWidth: 320,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 4,
  },
  goOnlineButtonPressed: {
    backgroundColor: '#1D4ED8',
    transform: [{ scale: 0.99 }],
  },
  goOnlineButtonDisabled: {
    opacity: 0.55,
  },
  goOnlineText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  errorText: {
    marginTop: 12,
    fontSize: 12.5,
    lineHeight: 17,
    color: '#DC2626',
    textAlign: 'center',
    includeFontPadding: false,
  },
});

