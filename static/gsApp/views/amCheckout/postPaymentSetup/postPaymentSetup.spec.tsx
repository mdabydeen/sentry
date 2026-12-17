import {IntegrationProviderFixture} from 'sentry-fixture/integrationProvider';
import {OrganizationFixture} from 'sentry-fixture/organization';
import {OrganizationIntegrationsFixture} from 'sentry-fixture/organizationIntegrations';

import {render, screen, userEvent} from 'sentry-test/reactTestingLibrary';

import * as pipelineModal from 'sentry/components/pipeline/modal';

import {PostPaymentSetup} from './postPaymentSetup';

describe('PostPaymentSetup', () => {
  const organization = OrganizationFixture({access: ['org:integrations']});
  const slackProvider = IntegrationProviderFixture({
    key: 'slack',
    slug: 'slack',
    name: 'Slack',
  });
  const slackIntegration = OrganizationIntegrationsFixture();

  function mockInstalledIntegrations(integrations: unknown[]) {
    MockApiClient.addMockResponse({
      url: `/organizations/${organization.slug}/integrations/`,
      body: integrations,
    });
  }

  beforeEach(() => {
    MockApiClient.addMockResponse({
      url: `/organizations/${organization.slug}/config/integrations/`,
      body: {providers: [slackProvider]},
    });
  });

  it('connects Slack from its card', async () => {
    mockInstalledIntegrations([]);
    jest.spyOn(pipelineModal, 'openPipelineModal').mockImplementation(({onComplete}) => {
      mockInstalledIntegrations([slackIntegration]);
      onComplete?.(slackIntegration as never);
    });
    render(<PostPaymentSetup />, {organization});

    await userEvent.click(await screen.findByRole('button', {name: 'Connect Slack'}));

    expect(await screen.findByText('Connected to Slack')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Connect Slack'})).not.toBeInTheDocument();
  });

  it('shows Slack as connected when it already is', async () => {
    mockInstalledIntegrations([slackIntegration]);
    render(<PostPaymentSetup />, {organization});

    expect(await screen.findByText('Connected to Slack')).toBeInTheDocument();
  });

  it('does not let a user without integration access connect Slack', async () => {
    mockInstalledIntegrations([]);
    render(<PostPaymentSetup />, {organization: OrganizationFixture({access: []})});

    expect(await screen.findByRole('button', {name: 'Connect Slack'})).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });
});
