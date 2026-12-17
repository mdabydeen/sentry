import {Fragment, useState} from 'react';

import {Button, LinkButton} from '@sentry/scraps/button';
import {Container} from '@sentry/scraps/layout';

import {t} from 'sentry/locale';
import {useExperiment} from 'sentry/utils/useExperiment';
import {useOrganization} from 'sentry/utils/useOrganization';

import type {Plan, Subscription} from 'getsentry/types';
import {isFirstPaidUpgrade} from 'getsentry/utils/billing';
import {
  CheckoutSuccessViewTracker,
  exploreSentryButtonAnalytics,
  viewSubscriptionButtonAnalytics,
} from 'getsentry/views/amCheckout/checkoutSuccessAnalytics';
import {
  CheckoutSuccess,
  CheckoutSuccessFeedbackButton,
  type CheckoutSuccessProps,
} from 'getsentry/views/amCheckout/components/checkoutSuccess';
import {
  CheckoutSuccessHeader,
  CheckoutSuccessLayout,
} from 'getsentry/views/amCheckout/components/checkoutSuccessLayout';
import {getSubscriptionOverviewUrl} from 'getsentry/views/amCheckout/utils';

import {PostPaymentHeader} from './postPaymentHeader';
import {PostPaymentSetup} from './postPaymentSetup';

const POST_PAYMENT_SETUP_EXPERIMENT = 'post-payment-setup-experiment';

interface CheckoutSuccessExperimentProps extends CheckoutSuccessProps {
  previousSubscription: Subscription;
}

export function CheckoutSuccessExperiment({
  previousSubscription,
  ...checkoutSuccessProps
}: CheckoutSuccessExperimentProps) {
  const {basePlan, invoice} = checkoutSuccessProps;
  const organization = useOrganization();

  // Eligibility comes before the flag, so only orgs that can see either arm are exposed.
  const isEligible =
    !!invoice && isFirstPaidUpgrade({previousSubscription, plan: basePlan});
  const {inExperiment} = useExperiment({
    feature: POST_PAYMENT_SETUP_EXPERIMENT,
    reportExposure: isEligible,
  });

  return (
    <Fragment>
      {/* Stays mounted while the screen changes, so the view is sent once. */}
      <CheckoutSuccessViewTracker
        // useExperiment falls back to 'control' without an assignment; send none instead.
        arm={organization.experiments?.[POST_PAYMENT_SETUP_EXPERIMENT]}
        isEligible={isEligible}
        isImmediateCharge={!!invoice}
        plan={basePlan}
        previousSubscription={previousSubscription}
      />
      {/* Eligible orgs always have a plan; checking it narrows the type for the button text. */}
      {basePlan && isEligible && inExperiment ? (
        <PostPaymentSetupFlow {...checkoutSuccessProps} basePlan={basePlan} />
      ) : (
        <CheckoutSuccessLayout header={<CheckoutSuccessHeader />}>
          <CheckoutSuccess {...checkoutSuccessProps} />
        </CheckoutSuccessLayout>
      )}
    </Fragment>
  );
}

interface PostPaymentSetupFlowProps extends CheckoutSuccessProps {
  basePlan: Plan;
}

function PostPaymentSetupFlow(checkoutSuccessProps: PostPaymentSetupFlowProps) {
  const organization = useOrganization();
  const [isExploring, setIsExploring] = useState(false);

  if (isExploring) {
    return (
      <CheckoutSuccessLayout
        background="primary"
        header={
          <PostPaymentHeader
            action={
              <LinkButton
                variant="transparent"
                to={getSubscriptionOverviewUrl(
                  organization,
                  checkoutSuccessProps.nextQueryParams
                )}
                {...viewSubscriptionButtonAnalytics('setup_page')}
              >
                {t('View your subscription')}
              </LinkButton>
            }
          />
        }
      >
        <PostPaymentSetup />
      </CheckoutSuccessLayout>
    );
  }

  return (
    <CheckoutSuccessLayout
      header={<PostPaymentHeader action={<CheckoutSuccessFeedbackButton />} />}
    >
      {/* Bottom padding lifts the centered receipt closer to the header. */}
      <Container paddingBottom="3xl">
        <CheckoutSuccess
          {...checkoutSuccessProps}
          showFeedbackButton={false}
          primaryAction={
            <Button
              variant="primary"
              onClick={() => setIsExploring(true)}
              {...exploreSentryButtonAnalytics}
            >
              {t('Get more out of %s', checkoutSuccessProps.basePlan.name)}
            </Button>
          }
        />
      </Container>
    </CheckoutSuccessLayout>
  );
}
