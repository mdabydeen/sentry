import {useState} from 'react';
import {motion} from 'motion/react';

import {Container, Flex, Stack} from '@sentry/scraps/layout';

import {useScmProviders} from 'sentry/components/onboarding/scm/useScmProviders';
import {ONBOARDING_STAGGER} from 'sentry/views/onboarding/animations';

import {ConnectCodeTask} from './connectCodeTask';
import {ConnectSlackTask} from './connectSlackTask';
import {InviteTeammatesTask} from './inviteTeammatesTask';
import {SETUP_PAGE_WIDTH} from './postPaymentHeader';
import {scaledFromDesign} from './setupTaskCard';
import {useSlackConnection} from './useSlackConnection';

const TASK_ORDER = ['invite', 'slack', 'code'] as const;

const SIDE_CARD_OFFSET = scaledFromDesign(59);
const MIDDLE_CARD_OFFSET = '0px';
// Room for the art that rises above a card, once the cards stack in one column.
const STACKED_CARD_OFFSET = '140px';

export function PostPaymentSetup() {
  const [hasInvited, setHasInvited] = useState(false);
  const {isConnected: isSlackConnected} = useSlackConnection();
  const {activeIntegrationExisting: connectedCodeHost} = useScmProviders();

  const isTaskDone = {
    invite: hasInvited,
    slack: isSlackConnected,
    code: connectedCodeHost !== null,
  };
  const nextTask = TASK_ORDER.find(task => !isTaskDone[task]);

  return (
    <Flex width="100%" justify="center" padding="0 2xl 2xl">
      <MotionFlex
        width="100%"
        maxWidth={SETUP_PAGE_WIDTH}
        direction={{zero: 'column', '5xl': 'row'}}
        align={{zero: 'center', '5xl': 'start'}}
        justify="between"
        {...ONBOARDING_STAGGER}
      >
        <SetupTaskSlot sideBySideOffset={SIDE_CARD_OFFSET}>
          <InviteTeammatesTask
            hasInvited={hasInvited}
            isPrimary={nextTask === 'invite'}
            onInvitesSent={() => setHasInvited(true)}
          />
        </SetupTaskSlot>
        <SetupTaskSlot sideBySideOffset={MIDDLE_CARD_OFFSET}>
          <ConnectSlackTask isPrimary={nextTask === 'slack'} />
        </SetupTaskSlot>
        <SetupTaskSlot sideBySideOffset={SIDE_CARD_OFFSET}>
          <ConnectCodeTask isPrimary={nextTask === 'code'} />
        </SetupTaskSlot>
      </MotionFlex>
    </Flex>
  );
}

interface SetupTaskSlotProps {
  children: React.ReactNode;
  /**
   * How far down the card sits when the cards are side by side.
   */
  sideBySideOffset: `${number}px`;
}

function SetupTaskSlot({children, sideBySideOffset}: SetupTaskSlotProps) {
  return (
    <Stack maxWidth="100%">
      <Container
        height={{zero: STACKED_CARD_OFFSET, '5xl': sideBySideOffset}}
        flexShrink={0}
      />
      {children}
    </Stack>
  );
}

const MotionFlex = motion.create(Flex);
