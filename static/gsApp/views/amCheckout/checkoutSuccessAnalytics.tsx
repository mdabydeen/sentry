import {useEffect, useRef} from 'react';

import {canInvite} from 'sentry/components/modals/inviteMembersModal/useInviteModal';
import {canManageIntegrations} from 'sentry/utils/integrationUtil';
import {useOrganization} from 'sentry/utils/useOrganization';

import type {Plan, Subscription} from 'getsentry/types';
import {
  trackGetsentryAnalytics,
  type GetsentryEventParameters,
} from 'getsentry/utils/trackGetsentryAnalytics';
import {useSetupTaskState} from 'getsentry/views/amCheckout/postPaymentSetup/useSetupTaskState';

type CheckoutSuccessViewedParams = GetsentryEventParameters['checkout_success.viewed'];

export function viewSubscriptionButtonAnalytics(surface: 'receipt' | 'setup_page') {
  return {
    analyticsEventKey: 'checkout_success.view_subscription_clicked',
    analyticsEventName: 'Checkout Success: View Subscription Clicked',
    analyticsParams: {surface},
  };
}

export const exploreSentryButtonAnalytics = {
  analyticsEventKey: 'checkout_success.explore_sentry_clicked',
  analyticsEventName: 'Checkout Success: Explore Sentry Clicked',
};

interface CheckoutSuccessViewTrackerProps {
  isEligible: boolean;
  isImmediateCharge: boolean;
  previousSubscription: Subscription;
  /**
   * The org's experiment assignment, if it has one. Sent only for eligible orgs.
   */
  arm?: string;
  plan?: Plan;
}

/**
 * Sends `checkout_success.viewed` once. For orgs in the experiment it waits for
 * the org's Slack and code host state, so the event records what the org had
 * when it was exposed.
 */
export function CheckoutSuccessViewTracker({
  arm,
  isEligible,
  isImmediateCharge,
  plan,
  previousSubscription,
}: CheckoutSuccessViewTrackerProps) {
  const params = {
    is_eligible: isEligible,
    is_immediate_charge: isImmediateCharge,
    plan: plan?.id,
    previous_plan: previousSubscription.plan,
  };

  if (!isEligible) {
    return <TrackCheckoutSuccessViewed params={params} />;
  }

  return (
    <EligibleCheckoutSuccessViewTracker
      params={{...params, arm, total_members: previousSubscription.totalMembers}}
    />
  );
}

function EligibleCheckoutSuccessViewTracker({
  params,
}: {
  params: CheckoutSuccessViewedParams;
}) {
  const organization = useOrganization();
  const {hasSlack, hasCodeHost, isPending} = useSetupTaskState();

  if (isPending) {
    return null;
  }

  return (
    <TrackCheckoutSuccessViewed
      params={{
        ...params,
        has_slack: hasSlack,
        has_scm: hasCodeHost,
        can_invite: canInvite(organization),
        can_install_integrations: canManageIntegrations(organization),
      }}
    />
  );
}

function TrackCheckoutSuccessViewed({params}: {params: CheckoutSuccessViewedParams}) {
  const organization = useOrganization();
  const hasTracked = useRef(false);

  useEffect(() => {
    if (hasTracked.current) {
      return;
    }
    hasTracked.current = true;
    trackGetsentryAnalytics('checkout_success.viewed', {organization, ...params});
  }, [organization, params]);

  return null;
}
