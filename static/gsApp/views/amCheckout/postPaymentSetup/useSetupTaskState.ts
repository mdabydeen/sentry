import {useScmProviders} from 'sentry/components/onboarding/scm/useScmProviders';

import {useSlackConnection} from './useSlackConnection';

/**
 * Whether the org already has Slack and a code host. Each is null when its
 * list failed to load.
 */
export function useSetupTaskState() {
  const slack = useSlackConnection();
  const codeHosts = useScmProviders();

  return {
    hasSlack: slack.isError ? null : slack.isConnected,
    hasCodeHost: codeHosts.isError ? null : codeHosts.activeIntegrationExisting !== null,
    isPending: slack.isPending || codeHosts.isPending,
  };
}
