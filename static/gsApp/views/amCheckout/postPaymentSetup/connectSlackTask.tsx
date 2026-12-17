import connectSlackIllustration from 'sentry-images/checkout/connect-slack.png';

import {t} from 'sentry/locale';
import {useAddIntegration} from 'sentry/utils/integrations/useAddIntegration';
import {
  canManageIntegrations,
  getIntegrationFeatureGate,
} from 'sentry/utils/integrationUtil';
import {useOrganization} from 'sentry/utils/useOrganization';

import {NoIntegrationAccessButton} from './noIntegrationAccessButton';
import {
  SetupTaskButton,
  SetupTaskCard,
  SetupTaskConnected,
  SetupTaskIllustration,
  SetupTaskPending,
} from './setupTaskCard';
import {useSlackConnection} from './useSlackConnection';

const ILLUSTRATION_PLACEMENT = {
  width: '425px',
  height: '382px',
  top: '-146px',
  left: '-42px',
} as const;

interface ConnectSlackTaskProps {
  isPrimary: boolean;
}

export function ConnectSlackTask({isPrimary}: ConnectSlackTaskProps) {
  return (
    <SetupTaskCard
      task="slack"
      illustration={
        <SetupTaskIllustration
          src={connectSlackIllustration}
          {...ILLUSTRATION_PLACEMENT}
        />
      }
      description={t(
        'Get Sentry alerts in your Slack channels, then resolve, archive or assign issues without leaving the conversation.'
      )}
      learnMoreUrl="https://docs.sentry.io/organization/integrations/notification-incidents/slack/"
    >
      <ConnectSlackAction isPrimary={isPrimary} />
    </SetupTaskCard>
  );
}

function ConnectSlackAction({isPrimary}: ConnectSlackTaskProps) {
  const organization = useOrganization();
  const {provider, isConnected, isPending, refetchConnection} = useSlackConnection();
  const {startFlow} = useAddIntegration();
  const label = t('Connect Slack');

  if (isPending) {
    return <SetupTaskPending />;
  }
  if (isConnected) {
    return <SetupTaskConnected>{t('Connected to Slack')}</SetupTaskConnected>;
  }
  if (!provider) {
    return null;
  }
  if (!canManageIntegrations(organization)) {
    return <NoIntegrationAccessButton>{label}</NoIntegrationAccessButton>;
  }

  const {IntegrationFeatures} = getIntegrationFeatureGate();

  return (
    <IntegrationFeatures
      organization={organization}
      features={provider.metadata.features}
    >
      {({disabled, disabledReason}) => (
        <SetupTaskButton
          isPrimary={isPrimary}
          disabled={disabled || !provider.canAdd}
          tooltipProps={disabled ? {title: disabledReason} : undefined}
          onClick={() =>
            startFlow({
              provider,
              organization,
              onInstall: () => refetchConnection(),
              analyticsParams: {view: 'post_payment_setup', already_installed: false},
              suppressSuccessMessage: true,
            })
          }
        >
          {label}
        </SetupTaskButton>
      )}
    </IntegrationFeatures>
  );
}
