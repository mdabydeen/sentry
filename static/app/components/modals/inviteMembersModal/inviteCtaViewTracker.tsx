import type {Organization} from 'sentry/types/organization';
import {trackAnalytics} from 'sentry/utils/analytics';
import type {InviteModalSource} from 'sentry/utils/analytics/growthAnalyticsEvents';
import {useTrackViewOnce} from 'sentry/utils/analytics/useTrackViewOnce';
import {useOrganization} from 'sentry/utils/useOrganization';

/**
 * Records that an invite entry point was shown. Pass the source that entry
 * point opens the invite modal with.
 */
export function trackInviteCtaViewed(
  organization: Organization | null,
  source: InviteModalSource
) {
  trackAnalytics('growth.invite_cta_viewed', {organization, source});
}

interface InviteCtaViewTrackerProps {
  source: InviteModalSource;
}

/**
 * Calls `trackInviteCtaViewed` once each time it mounts. Next to an entry point
 * that stays on screen that is once per visit; inside a tooltip it is once per
 * showing. For an entry point inside a menu, call `trackInviteCtaViewed` when
 * the menu opens.
 */
export function InviteCtaViewTracker({source}: InviteCtaViewTrackerProps) {
  const organization = useOrganization();
  useTrackViewOnce(() => trackInviteCtaViewed(organization, source));

  return null;
}
