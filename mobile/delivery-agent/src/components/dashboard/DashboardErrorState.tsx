import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { RefreshIcon, WifiErrorIcon } from './DashboardIcons';

interface DashboardErrorStateProps {
  isNetworkError?: boolean;
  message?: string | null;
  isRetrying?: boolean;
  onRetry: () => void;
}

export function DashboardErrorState({
  isNetworkError = true,
  message = null,
  isRetrying = false,
  onRetry,
}: DashboardErrorStateProps) {
  const title = isNetworkError ? 'No Internet Connection' : 'Unable to Load Dashboard';
  const description = isNetworkError
    ? 'Please check your internet connection\nand try again.'
    : message || 'Something went wrong while loading your dashboard. Please try again.';

  return (
    <View style={styles.wrapper}>
      <View style={styles.card}>
        <WifiErrorIcon />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>

        <Pressable
          onPress={onRetry}
          disabled={isRetrying}
          accessibilityRole="button"
          accessibilityLabel="Retry loading dashboard"
          style={({ pressed }) => [
            styles.retryButton,
            pressed && !isRetrying && styles.retryButtonPressed,
            isRetrying && styles.retryButtonDisabled,
          ]}>
          {isRetrying ? (
            <ActivityIndicator size="small" color="#2563EB" />
          ) : (
            <RefreshIcon color="#2563EB" />
          )}
          <Text style={styles.retryText}>{isRetrying ? 'Retrying...' : 'Retry'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function RefreshErrorBanner({
  isNetworkError = true,
  message = null,
  isRetrying = false,
  onRetry,
}: DashboardErrorStateProps) {
  const bannerMessage = isNetworkError
    ? 'No internet connection. Showing last loaded data.'
    : message || 'Unable to refresh dashboard. Showing last loaded data.';

  return (
    <View style={styles.bannerCard} accessibilityLiveRegion="polite">
      <View style={styles.bannerTextCol}>
        <Text style={styles.bannerTitle}>
          {isNetworkError ? 'Connection Error' : 'Refresh Failed'}
        </Text>
        <Text style={styles.bannerMessage}>{bannerMessage}</Text>
      </View>

      <Pressable
        onPress={onRetry}
        disabled={isRetrying}
        accessibilityRole="button"
        accessibilityLabel="Retry refreshing dashboard"
        style={({ pressed }) => [
          styles.bannerRetryBtn,
          pressed && !isRetrying && styles.bannerRetryBtnPressed,
          isRetrying && styles.retryButtonDisabled,
        ]}>
        {isRetrying ? (
          <ActivityIndicator size="small" color="#2563EB" />
        ) : (
          <RefreshIcon color="#2563EB" />
        )}
        <Text style={styles.bannerRetryText}>{isRetrying ? 'Retrying' : 'Retry'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    paddingHorizontal: 24,
    paddingVertical: 28,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
    marginTop: 16,
    includeFontPadding: false,
  },
  description: {
    fontSize: 13,
    lineHeight: 19,
    color: '#475569',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 22,
    includeFontPadding: false,
  },
  retryButton: {
    width: '100%',
    maxWidth: 220,
    height: 44,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#60A5FA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  retryButtonPressed: {
    backgroundColor: '#EFF6FF',
  },
  retryButtonDisabled: {
    opacity: 0.65,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563EB',
    includeFontPadding: false,
  },
  bannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bannerTextCol: {
    flex: 1,
    gap: 2,
  },
  bannerTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#991B1B',
    includeFontPadding: false,
  },
  bannerMessage: {
    fontSize: 11.5,
    lineHeight: 16,
    color: '#B91C1C',
    includeFontPadding: false,
  },
  bannerRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 9,
    paddingHorizontal: 11,
    height: 34,
  },
  bannerRetryBtnPressed: {
    backgroundColor: '#EFF6FF',
  },
  bannerRetryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
    includeFontPadding: false,
  },
});

