import {OrganizationFixture} from 'sentry-fixture/organization';

import {InvoiceFixture} from 'getsentry-test/fixtures/invoice';
import {PlanDetailsLookupFixture} from 'getsentry-test/fixtures/planDetailsLookup';
import {SubscriptionFixture} from 'getsentry-test/fixtures/subscription';
import {
  render,
  renderGlobalModal,
  screen,
  userEvent,
  waitFor,
} from 'sentry-test/reactTestingLibrary';

import {registerOverride} from 'sentry/overrideRegistry';

import {PreviewDataFixture} from 'getsentry/__fixtures__/previewData';
import {_resetExposureTracking, useExperiment} from 'getsentry/overrides/useExperiment';

import {CheckoutSuccessExperiment} from './checkoutSuccessExperiment';

const EXPERIMENT = 'post-payment-setup-experiment';

describe('CheckoutSuccessExperiment', () => {
  const controlOrganization = OrganizationFixture({
    experiments: {[EXPERIMENT]: 'control'},
  });
  const testOrganization = OrganizationFixture({
    features: [EXPERIMENT],
    experiments: {[EXPERIMENT]: 'active'},
  });
  const freeSubscription = SubscriptionFixture({
    organization: testOrganization,
    isFree: true,
  });
  const paidSubscription = SubscriptionFixture({
    organization: testOrganization,
    plan: 'am3_team',
    isFree: false,
  });
  const teamPlan = PlanDetailsLookupFixture('am3_team');
  const exposureUrl = `/organizations/${testOrganization.slug}/experiment-exposure/`;

  let exposureRequest: jest.Mock;

  beforeEach(() => {
    registerOverride('react-hook:use-experiment', useExperiment);
    _resetExposureTracking();
    exposureRequest = MockApiClient.addMockResponse({url: exposureUrl, method: 'POST'});
    MockApiClient.addMockResponse({
      url: `/organizations/${testOrganization.slug}/config/integrations/`,
      body: {providers: []},
    });
    MockApiClient.addMockResponse({
      url: `/organizations/${testOrganization.slug}/integrations/`,
      body: [],
    });
  });

  it('keeps the current screen for control and reports exposure', async () => {
    render(
      <CheckoutSuccessExperiment
        invoice={InvoiceFixture()}
        basePlan={teamPlan}
        nextQueryParams={[]}
        previousSubscription={freeSubscription}
      />,
      {organization: controlOrganization}
    );

    expect(
      await screen.findByText('Pleasure doing business with you')
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Get more out of Team'})
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'View your subscription'})
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(exposureRequest).toHaveBeenCalledWith(
        exposureUrl,
        expect.objectContaining({
          data: {experimentName: EXPERIMENT, assignment: 'control'},
        })
      )
    );
  });

  it('offers the setup page to the test arm and reports exposure', async () => {
    render(
      <CheckoutSuccessExperiment
        invoice={InvoiceFixture()}
        basePlan={teamPlan}
        nextQueryParams={[]}
        previousSubscription={freeSubscription}
      />,
      {organization: testOrganization}
    );

    const getMoreOutOfPlan = await screen.findByRole('button', {
      name: 'Get more out of Team',
    });
    expect(
      screen.queryByRole('button', {name: 'View your subscription'})
    ).not.toBeInTheDocument();

    await userEvent.click(getMoreOutOfPlan);

    expect(screen.getByRole('button', {name: 'Invite Teammates'})).toBeInTheDocument();
    expect(
      screen.getByRole('button', {name: 'View your subscription'})
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Pleasure doing business with you')
    ).not.toBeInTheDocument();
    expect(exposureRequest).toHaveBeenCalledWith(
      exposureUrl,
      expect.objectContaining({data: {experimentName: EXPERIMENT, assignment: 'active'}})
    );
  });

  it('leaves out an org that was already paying', async () => {
    render(
      <CheckoutSuccessExperiment
        invoice={InvoiceFixture()}
        basePlan={teamPlan}
        nextQueryParams={[]}
        previousSubscription={paidSubscription}
      />,
      {organization: testOrganization}
    );

    expect(
      await screen.findByText('Pleasure doing business with you')
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Get more out of Team'})
    ).not.toBeInTheDocument();
    expect(exposureRequest).not.toHaveBeenCalled();
  });

  it('leaves out an upgrade that was scheduled rather than charged now', async () => {
    render(
      <CheckoutSuccessExperiment
        previewData={PreviewDataFixture({})}
        basePlan={teamPlan}
        nextQueryParams={[]}
        previousSubscription={freeSubscription}
      />,
      {organization: testOrganization}
    );

    expect(await screen.findByText(/^Consider it done/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', {name: 'Get more out of Team'})
    ).not.toBeInTheDocument();
    expect(exposureRequest).not.toHaveBeenCalled();
  });

  it('offers another invite once teammates are invited', async () => {
    MockApiClient.addMockResponse({
      url: `/organizations/${testOrganization.slug}/members/me/`,
      body: {orgRoleList: []},
    });
    MockApiClient.addMockResponse({
      url: `/organizations/${testOrganization.slug}/members/`,
      method: 'POST',
    });
    const organization = {...testOrganization, access: ['member:write' as const]};
    render(
      <CheckoutSuccessExperiment
        invoice={InvoiceFixture()}
        basePlan={teamPlan}
        nextQueryParams={[]}
        previousSubscription={freeSubscription}
      />,
      {organization}
    );
    renderGlobalModal({organization});

    await userEvent.click(
      await screen.findByRole('button', {name: 'Get more out of Team'})
    );
    await userEvent.click(screen.getByRole('button', {name: 'Invite Teammates'}));
    await userEvent.type(
      await screen.findByRole('combobox', {name: 'Email Addresses'}),
      'teammate@example.com'
    );
    await userEvent.tab();
    await userEvent.click(screen.getByRole('button', {name: 'Send invite'}));

    expect(
      await screen.findByRole('button', {name: 'Add another teammate', hidden: true})
    ).toBeInTheDocument();
  });
});
