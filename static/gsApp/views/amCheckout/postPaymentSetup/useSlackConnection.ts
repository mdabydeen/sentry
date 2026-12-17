import {useQuery} from '@tanstack/react-query';

import type {OrganizationIntegration} from 'sentry/types/integrations';
import {apiOptions} from 'sentry/utils/api/apiOptions';
import {useOrganization} from 'sentry/utils/useOrganization';
import {organizationConfigIntegrationsQueryOptions} from 'sentry/views/settings/organizationRepositories/hooks/organizationConfigIntegrationsQueryOptions';

const SLACK_PROVIDER_KEY = 'slack';

export function useSlackConnection() {
  const organization = useOrganization();
  const providersQuery = useQuery(
    organizationConfigIntegrationsQueryOptions({organization})
  );
  // Asks for Slack only: the full list is paginated, so Slack could fall off its first page.
  const integrationsQuery = useQuery(
    apiOptions.as<OrganizationIntegration[]>()(
      '/organizations/$organizationIdOrSlug/integrations/',
      {
        path: {organizationIdOrSlug: organization.slug},
        query: {providerKey: SLACK_PROVIDER_KEY, includeConfig: 0},
        staleTime: 0,
      }
    )
  );

  return {
    provider: providersQuery.data?.providers.find(
      provider => provider.key === SLACK_PROVIDER_KEY
    ),
    isConnected: (integrationsQuery.data ?? []).some(
      integration =>
        integration.status === 'active' &&
        integration.organizationIntegrationStatus === 'active'
    ),
    // Only a failed first load: a failed refetch keeps the cached data.
    isError: integrationsQuery.isLoadingError,
    isPending: providersQuery.isPending || integrationsQuery.isPending,
    refetchConnection: integrationsQuery.refetch,
  };
}
