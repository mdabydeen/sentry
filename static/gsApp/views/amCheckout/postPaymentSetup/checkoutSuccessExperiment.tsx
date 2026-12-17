import {useState} from 'react';

import {Button, LinkButton} from '@sentry/scraps/button';
import {Container} from '@sentry/scraps/layout';

import {t} from 'sentry/locale';
import {useExperiment} from 'sentry/utils/useExperiment';
import {useOrganization} from 'sentry/utils/useOrganization';

import type {Subscription} from 'getsentry/types';
import {isFirstPaidUpgrade} from 'getsentry/utils/billing';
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
  const {basePlan, invoice, nextQueryParams} = checkoutSuccessProps;
  const organization = useOrganization();
  const [isExploring, setIsExploring] = useState(false);

  // Eligibility comes before the flag, so only orgs that can see either arm are exposed.
  const isEligible =
    !!invoice && isFirstPaidUpgrade({previousSubscription, plan: basePlan});
  const {inExperiment} = useExperiment({
    feature: POST_PAYMENT_SETUP_EXPERIMENT,
    reportExposure: isEligible,
  });

  // Eligible orgs always have a plan; checking it here narrows the type for the button text.
  if (!basePlan || !isEligible || !inExperiment) {
    return (
      <CheckoutSuccessLayout header={<CheckoutSuccessHeader />}>
        <CheckoutSuccess {...checkoutSuccessProps} />
      </CheckoutSuccessLayout>
    );
  }

  if (isExploring) {
    return (
      <CheckoutSuccessLayout
        background="primary"
        header={
          <PostPaymentHeader
            action={
              <LinkButton
                variant="transparent"
                to={getSubscriptionOverviewUrl(organization, nextQueryParams)}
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
            <Button variant="primary" onClick={() => setIsExploring(true)}>
              {t('Get more out of %s', basePlan.name)}
            </Button>
          }
        />
      </Container>
    </CheckoutSuccessLayout>
  );
}
