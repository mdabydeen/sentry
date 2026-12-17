import {Fragment, useEffect, useState} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';

import {Alert} from '@sentry/scraps/alert';
import {Stack} from '@sentry/scraps/layout';
import type {ModalRenderProps} from '@sentry/scraps/modal';
import {Text} from '@sentry/scraps/text';

import {
  PipelineModal,
  type OpenPipelineModalOptions,
} from 'sentry/components/pipeline/modal';
import {Placeholder} from 'sentry/components/placeholder';
import {t} from 'sentry/locale';
import type {Integration, IntegrationProvider} from 'sentry/types/integrations';
import {apiOptions} from 'sentry/utils/api/apiOptions';
import {safeParseQueryKey} from 'sentry/utils/api/apiQueryKey';
import {useOrganization} from 'sentry/utils/useOrganization';
import {organizationConfigIntegrationsQueryOptions} from 'sentry/views/settings/organizationRepositories/hooks/organizationConfigIntegrationsQueryOptions';

import {ScmProviderPills} from './scmProviderPills';

interface ScmConnectModalProps extends ModalRenderProps {
  analyticsFlow: React.ComponentProps<typeof ScmProviderPills>['analyticsFlow'];
  description: React.ReactNode;
  isOfferedProvider: (provider: IntegrationProvider) => boolean;
  onInstall: (integration: Integration) => void;
  title: string;
}

/**
 * Lists source control providers and runs the chosen one's install without
 * leaving the modal.
 */
export function ScmConnectModal({
  analyticsFlow,
  description,
  isOfferedProvider,
  onInstall,
  title,
  ...modalProps
}: ScmConnectModalProps) {
  const {Header, Body} = modalProps;
  const organization = useOrganization();
  const queryClient = useQueryClient();
  const {data, isPending, isLoadingError} = useQuery(
    organizationConfigIntegrationsQueryOptions({organization})
  );
  const providers = (data?.providers ?? []).filter(isOfferedProvider);
  const [installPipeline, setInstallPipeline] =
    useState<OpenPipelineModalOptions<'integration'>>();

  useEffect(() => () => installPipeline?.onClose?.(), [installPipeline]);

  function handleInstall(integration: Integration) {
    onInstall(integration);

    void queryClient.invalidateQueries({
      ...apiOptions.queryFilter('/organizations/$organizationIdOrSlug/integrations/', {
        path: {organizationIdOrSlug: organization.slug},
      }),
      predicate: ({queryKey}) => {
        const query = safeParseQueryKey(queryKey)?.options.query;
        return (
          (!query?.providerKey || query.providerKey === integration.provider.key) &&
          (!query?.integrationType || query.integrationType === 'source_code_management')
        );
      },
    });
  }

  if (installPipeline) {
    return (
      <PipelineModal
        {...modalProps}
        type={installPipeline.type}
        provider={installPipeline.provider}
        initialData={installPipeline.initialData}
        title={installPipeline.title}
        description={installPipeline.description}
        onComplete={installPipeline.onComplete}
        onError={installPipeline.onError}
        onBack={() => setInstallPipeline(undefined)}
        closeModal={() => setInstallPipeline(undefined)}
      />
    );
  }

  return (
    <Fragment>
      <Header title={title} />
      <Body>
        <Stack gap="xl">
          <Text>{description}</Text>
          {isPending ? (
            <Placeholder height="36px" width="240px" />
          ) : isLoadingError ? (
            <Alert variant="danger">
              {t("Couldn't load the source control providers. Try again in a moment.")}
            </Alert>
          ) : (
            <ScmProviderPills
              analyticsFlow={analyticsFlow}
              providers={providers}
              onInstall={handleInstall}
              openInstallPipeline={setInstallPipeline}
            />
          )}
        </Stack>
      </Body>
    </Fragment>
  );
}
