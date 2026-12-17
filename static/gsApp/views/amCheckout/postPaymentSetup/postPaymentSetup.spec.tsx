import {Fragment} from 'react';
import {GitHubIntegrationFixture} from 'sentry-fixture/githubIntegration';
import {GitHubIntegrationProviderFixture} from 'sentry-fixture/githubIntegrationProvider';
import {IntegrationProviderFixture} from 'sentry-fixture/integrationProvider';
import {OrganizationFixture} from 'sentry-fixture/organization';
import {OrganizationIntegrationsFixture} from 'sentry-fixture/organizationIntegrations';

import {render, screen, userEvent} from 'sentry-test/reactTestingLibrary';

import {Button} from '@sentry/scraps/button';
import {GlobalModal} from '@sentry/scraps/modal';
import {TrackingContextProvider} from '@sentry/scraps/trackingContext';

import * as pipelineModal from 'sentry/components/pipeline/modal';

import {trackGetsentryAnalytics} from 'getsentry/utils/trackGetsentryAnalytics';

import {PostPaymentSetup} from './postPaymentSetup';

jest.mock('getsentry/utils/trackGetsentryAnalytics');

describe('PostPaymentSetup', () => {
  const organization = OrganizationFixture({access: ['org:integrations']});
  const slackProvider = IntegrationProviderFixture({
    key: 'slack',
    slug: 'slack',
    name: 'Slack',
  });
  const slackIntegration = OrganizationIntegrationsFixture();
  const githubIntegration = GitHubIntegrationFixture();
  const integrationsUrl = `/organizations/${organization.slug}/integrations/`;

  function mockSlackIntegrations(integrations: unknown[]) {
    MockApiClient.addMockResponse({
      url: integrationsUrl,
      body: integrations,
      match: [MockApiClient.matchQuery({providerKey: 'slack'})],
    });
  }

  function mockCodeIntegrations(integrations: unknown[]) {
    MockApiClient.addMockResponse({
      url: integrationsUrl,
      body: integrations,
      match: [MockApiClient.matchQuery({integrationType: 'source_code_management'})],
    });
  }

  beforeEach(() => {
    MockApiClient.addMockResponse({
      url: `/organizations/${organization.slug}/config/integrations/`,
      body: {providers: [slackProvider, GitHubIntegrationProviderFixture()]},
    });
    mockSlackIntegrations([]);
    mockCodeIntegrations([]);
  });

  it('connects Slack from its card', async () => {
    jest.spyOn(pipelineModal, 'openPipelineModal').mockImplementation(({onComplete}) => {
      mockSlackIntegrations([slackIntegration]);
      onComplete?.(slackIntegration as never);
    });
    render(<PostPaymentSetup />, {organization});

    await userEvent.click(await screen.findByRole('button', {name: 'Connect Slack'}));

    expect(await screen.findByText('Connected to Slack')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Connect Slack'})).not.toBeInTheDocument();
  });

  it('connects a code host from its card', async () => {
    jest
      .spyOn(pipelineModal, 'PipelineModal')
      .mockImplementation(({onComplete, closeModal}) => (
        <Button
          onClick={() => {
            mockCodeIntegrations([githubIntegration]);
            onComplete?.(githubIntegration as never);
            closeModal();
          }}
        >
          Finish install
        </Button>
      ));
    // One tree, so the modal and the page share a query client as they do in the app.
    render(
      <Fragment>
        <PostPaymentSetup />
        <GlobalModal />
      </Fragment>,
      {organization}
    );

    await userEvent.click(await screen.findByRole('button', {name: 'Connect code'}));
    await userEvent.click(await screen.findByRole('button', {name: 'Add GitHub'}));
    await userEvent.click(screen.getByRole('button', {name: 'Finish install'}));

    expect(await screen.findByText('Connected to GitHub')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Add GitHub'})).not.toBeInTheDocument();
  });

  it('shows what is already connected', async () => {
    mockSlackIntegrations([slackIntegration]);
    mockCodeIntegrations([githubIntegration]);
    render(<PostPaymentSetup />, {organization});

    expect(await screen.findByText('Connected to Slack')).toBeInTheDocument();
    expect(await screen.findByText('Connected to GitHub')).toBeInTheDocument();
  });

  it('does not let a user without integration access connect anything', async () => {
    render(<PostPaymentSetup />, {organization: OrganizationFixture({access: []})});

    expect(await screen.findByRole('button', {name: 'Connect Slack'})).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(await screen.findByRole('button', {name: 'Connect code'})).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('sends one click event when a card action is clicked', async () => {
    const trackClick = jest.fn();
    render(
      <TrackingContextProvider value={trackClick}>
        <PostPaymentSetup />
      </TrackingContextProvider>,
      {organization}
    );

    await userEvent.click(await screen.findByRole('button', {name: 'Connect code'}));

    const cardClicks = trackClick.mock.calls.filter(
      ([props]) => props.analyticsEventKey === 'post_payment_setup.card_clicked'
    );
    expect(cardClicks).toHaveLength(1);
    expect(cardClicks[0]![0].analyticsParams).toEqual(
      expect.objectContaining({task: 'code', is_primary: false, card_state: 'todo'})
    );
  });

  it("sends one event when a card's Learn more is clicked", async () => {
    render(<PostPaymentSetup />, {organization});

    const learnMoreLinks = await screen.findAllByRole('link', {name: 'Learn more'});
    await userEvent.click(learnMoreLinks[1]!);

    expect(trackGetsentryAnalytics).toHaveBeenCalledTimes(1);
    expect(trackGetsentryAnalytics).toHaveBeenCalledWith(
      'post_payment_setup.learn_more_clicked',
      {organization, task: 'slack'}
    );
  });
});
