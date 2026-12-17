import connectCodeIllustration from 'sentry-images/checkout/connect-code.png';

import {Button} from '@sentry/scraps/button';
import {openModal} from '@sentry/scraps/modal';

import {ScmConnectModal} from 'sentry/components/onboarding/scm/scmConnectModal';
import {useScmProviders} from 'sentry/components/onboarding/scm/useScmProviders';
import {t} from 'sentry/locale';
import {canManageIntegrations, isScmProvider} from 'sentry/utils/integrationUtil';
import {useOrganization} from 'sentry/utils/useOrganization';

import {NoIntegrationAccessButton} from './noIntegrationAccessButton';
import {
  SetupTaskCard,
  SetupTaskConnected,
  SetupTaskIllustration,
  SetupTaskPending,
} from './setupTaskCard';

const ILLUSTRATION_PLACEMENT = {
  width: '455px',
  height: '432px',
  top: '-171px',
  left: '-50px',
  cssTransform: 'rotate(-18.71deg)',
} as const;

interface ConnectCodeTaskProps {
  isPrimary: boolean;
}

export function ConnectCodeTask({isPrimary}: ConnectCodeTaskProps) {
  return (
    <SetupTaskCard
      illustration={
        <SetupTaskIllustration
          src={connectCodeIllustration}
          {...ILLUSTRATION_PLACEMENT}
        />
      }
      description={t(
        'Connect your repos to jump from stack traces to your code, find the suspect commits behind errors, and resolve issues straight from your PRs.'
      )}
      learnMoreUrl="https://docs.sentry.io/organization/integrations/source-code-mgmt/"
    >
      <ConnectCodeAction isPrimary={isPrimary} />
    </SetupTaskCard>
  );
}

function ConnectCodeAction({isPrimary}: ConnectCodeTaskProps) {
  const organization = useOrganization();
  const {activeIntegrationExisting, isPending} = useScmProviders();
  const label = t('Connect code');

  if (isPending) {
    return <SetupTaskPending />;
  }
  if (activeIntegrationExisting) {
    return (
      <SetupTaskConnected>
        {t('Connected to %s', activeIntegrationExisting.provider.name)}
      </SetupTaskConnected>
    );
  }
  if (!canManageIntegrations(organization)) {
    return <NoIntegrationAccessButton>{label}</NoIntegrationAccessButton>;
  }

  return (
    <Button variant={isPrimary ? 'primary' : 'secondary'} onClick={openConnectCodeModal}>
      {label}
    </Button>
  );
}

function openConnectCodeModal() {
  openModal(
    modalProps => (
      <ScmConnectModal
        {...modalProps}
        title={t('Connect your code')}
        description={t(
          'Pick where your code lives. Sentry asks that provider for access next.'
        )}
        analyticsFlow="post-payment-setup"
        isOfferedProvider={isScmProvider}
        onInstall={modalProps.closeModal}
      />
    ),
    {closeEvents: 'escape-key'}
  );
}
