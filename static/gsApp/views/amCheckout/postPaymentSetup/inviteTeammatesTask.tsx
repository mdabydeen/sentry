import inviteTeammatesIllustration from 'sentry-images/checkout/invite-teammates.png';

import {openInviteMembersModal} from 'sentry/actionCreators/modal';
import {t} from 'sentry/locale';

import {SetupTaskButton, SetupTaskCard, SetupTaskIllustration} from './setupTaskCard';

const ILLUSTRATION_PLACEMENT = {
  width: '434px',
  height: '191px',
  top: '4px',
  left: '-49px',
  cssTransform: 'scaleX(-1) rotate(20.18deg)',
} as const;

interface InviteTeammatesTaskProps {
  hasInvited: boolean;
  isPrimary: boolean;
  onInvitesSent: () => void;
}

export function InviteTeammatesTask({
  hasInvited,
  isPrimary,
  onInvitesSent,
}: InviteTeammatesTaskProps) {
  return (
    <SetupTaskCard
      task="invite"
      illustration={
        <SetupTaskIllustration
          src={inviteTeammatesIllustration}
          {...ILLUSTRATION_PLACEMENT}
        />
      }
      description={t(
        'Bring your team into Sentry so everyone can see, investigate and fix issues.'
      )}
      learnMoreUrl="https://docs.sentry.io/organization/membership/"
    >
      <SetupTaskButton
        isPrimary={isPrimary}
        isDone={hasInvited}
        onClick={() =>
          openInviteMembersModal({source: 'post_payment_setup', onInvitesSent})
        }
      >
        {hasInvited ? t('Add another teammate') : t('Invite Teammates')}
      </SetupTaskButton>
    </SetupTaskCard>
  );
}
