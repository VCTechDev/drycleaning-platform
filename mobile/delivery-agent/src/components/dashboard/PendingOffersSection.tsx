import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getTaskTitle } from '../../services/logistics';
import type { PendingOfferItem } from '../../types/logistics';
import { ClockIcon, OpenBoxEmptyIcon, ShoppingBagIcon } from './DashboardIcons';

interface PendingOfferCardProps {
  offer: PendingOfferItem;
  onAccept?: (offer: PendingOfferItem) => void;
  onReject?: (offer: PendingOfferItem) => void;
}

export function PendingOfferCard({ offer, onAccept, onReject }: PendingOfferCardProps) {
  const title = getTaskTitle(offer.taskType);
  const subtitle = offer.distanceLabel
    ? `${offer.locationLabel} \u2022 ${offer.distanceLabel}`
    : offer.locationLabel;

  return (
    <View style={styles.offerCard}>
      <View style={styles.offerTopRow}>
        <View style={styles.offerIconBox}>
          <ShoppingBagIcon color="#D97706" />
        </View>

        <View style={styles.offerInfoCol}>
          <View style={styles.offerHeaderRow}>
            <Text style={styles.offerTitle} numberOfLines={1}>
              {title}
            </Text>
            <View style={styles.orderBadge}>
              <Text style={styles.orderBadgeText}>{offer.orderNumber}</Text>
            </View>
          </View>

          <Text style={styles.offerLocation} numberOfLines={1}>
            {subtitle}
          </Text>

          {offer.expiresInLabel ? (
            <View style={styles.expiryRow}>
              <ClockIcon color="#F59E0B" size={14} />
              <Text style={styles.expiryText}>
                Offer expires in <Text style={styles.expiryHighlight}>{offer.expiresInLabel}</Text>
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={() => onReject?.(offer)}
          accessibilityRole="button"
          accessibilityLabel={`Reject offer ${offer.orderNumber}`}
          style={({ pressed }) => [styles.rejectButton, pressed && styles.rejectButtonPressed]}>
          <Text style={styles.rejectButtonText}>Reject</Text>
        </Pressable>

        <Pressable
          onPress={() => onAccept?.(offer)}
          accessibilityRole="button"
          accessibilityLabel={`Accept offer ${offer.orderNumber}`}
          style={({ pressed }) => [styles.acceptButton, pressed && styles.acceptButtonPressed]}>
          <Text style={styles.acceptButtonText}>Accept</Text>
        </Pressable>
      </View>
    </View>
  );
}

interface PendingOffersSectionProps {
  offers: PendingOfferItem[];
  isOfferFeedAvailable?: boolean;
  onPressSeeAll?: () => void;
  onAcceptOffer?: (offer: PendingOfferItem) => void;
  onRejectOffer?: (offer: PendingOfferItem) => void;
}

export function PendingOffersSection({
  offers,
  isOfferFeedAvailable = true,
  onPressSeeAll,
  onAcceptOffer,
  onRejectOffer,
}: PendingOffersSectionProps) {
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.sectionHeaderLeft}>
          <ShoppingBagIcon color="#1E293B" />
          <Text style={styles.sectionTitle}>
            {isOfferFeedAvailable && offers.length > 0
              ? `Pending Offers (${offers.length})`
              : 'Pending Offers'}
          </Text>
        </View>

        {isOfferFeedAvailable && offers.length > 0 && onPressSeeAll ? (
          <Pressable
            onPress={onPressSeeAll}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="See all pending offers">
            <Text style={styles.seeAllText}>See All</Text>
          </Pressable>
        ) : null}
      </View>

      {!isOfferFeedAvailable ? (
        <View style={styles.emptyInner}>
          <OpenBoxEmptyIcon />
          <Text style={styles.emptyTitle}>Offer Feed Not Connected</Text>
          <Text style={styles.emptySubtitle}>
            {'Pending offers cannot be queried yet.\n'}
            {"You'll see offers here when available."}
          </Text>
        </View>
      ) : offers.length === 0 ? (
        <View style={styles.emptyInner}>
          <OpenBoxEmptyIcon />
          <Text style={styles.emptyTitle}>No Pending Offers</Text>
          <Text style={styles.emptySubtitle}>
            {'No new offers right now.\n'}
            {"You'll see offers here when available."}
          </Text>
        </View>
      ) : (
        <View style={styles.offersList}>
          {offers.map((offer) => (
            <PendingOfferCard
              key={String(offer.id)}
              offer={offer}
              onAccept={onAcceptOffer}
              onReject={onRejectOffer}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  seeAllText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#2563EB',
    includeFontPadding: false,
  },
  offersList: {
    gap: 10,
  },
  offerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8EEF7',
    padding: 12,
    gap: 12,
  },
  offerTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  offerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerInfoCol: {
    flex: 1,
    gap: 4,
  },
  offerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  offerTitle: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  orderBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  orderBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#1E40AF',
    includeFontPadding: false,
  },
  offerLocation: {
    fontSize: 12,
    lineHeight: 16,
    color: '#475569',
    includeFontPadding: false,
  },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  expiryText: {
    fontSize: 11.5,
    color: '#64748B',
    includeFontPadding: false,
  },
  expiryHighlight: {
    fontWeight: '700',
    color: '#EA580C',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rejectButton: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectButtonPressed: {
    backgroundColor: '#F8FAFC',
  },
  rejectButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    includeFontPadding: false,
  },
  acceptButton: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptButtonPressed: {
    backgroundColor: '#1D4ED8',
  },
  acceptButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  emptyInner: {
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 12,
  },
  emptyTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 10,
    includeFontPadding: false,
  },
  emptySubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    includeFontPadding: false,
  },
});

