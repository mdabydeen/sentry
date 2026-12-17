import {createContext, useContext} from 'react';
import styled from '@emotion/styled';
import {IconCircleCheckmark} from '@sentry/icons/circleCheckmark';
import {motion} from 'motion/react';

import {Button, type ButtonProps} from '@sentry/scraps/button';
import {Image} from '@sentry/scraps/image';
import {Container, Flex, Stack} from '@sentry/scraps/layout';
import {ExternalLink} from '@sentry/scraps/link';
import {Text} from '@sentry/scraps/text';

import {Placeholder} from 'sentry/components/placeholder';
import {t} from 'sentry/locale';
import {useOrganization} from 'sentry/utils/useOrganization';
import {ONBOARDING_ENTER} from 'sentry/views/onboarding/animations';

import {
  setupTaskButtonAnalytics,
  trackSetupTaskLearnMore,
} from 'getsentry/views/amCheckout/checkoutSuccessAnalytics';

import type {SetupTaskKey} from './setupTasks';

// The design draws cards 386px wide. They are shown smaller, and their art with them.
const CARD_SCALE = 0.88;

export function scaledFromDesign(designPixels: number): `${number}px` {
  return `${Math.round(designPixels * CARD_SCALE)}px`;
}

const CARD_WIDTH = scaledFromDesign(386);
const CARD_MIN_HEIGHT = scaledFromDesign(541);
const ILLUSTRATION_AREA_HEIGHT = scaledFromDesign(200);
const COPY_TOP_GAP = scaledFromDesign(48);
// The height of the action button, so a card does not jump as its action loads or completes.
const TASK_ACTION_HEIGHT = '36px';

interface SetupTaskCardProps {
  /**
   * The task's action, or what it shows once the task is done.
   */
  children: React.ReactNode;
  description: string;
  illustration: React.ReactNode;
  learnMoreUrl: string;
  task: SetupTaskKey;
}

const SetupTaskContext = createContext<SetupTaskKey | null>(null);

export function SetupTaskCard({
  children,
  description,
  illustration,
  learnMoreUrl,
  task,
}: SetupTaskCardProps) {
  const organization = useOrganization();

  return (
    <MotionStack
      width={CARD_WIDTH}
      maxWidth="100%"
      minHeight={CARD_MIN_HEIGHT}
      padding="2xl"
      background="primary"
      borderColor="primary"
      radius="xl"
      {...ONBOARDING_ENTER}
    >
      <Stack gap="xl" flexGrow={1} padding="xl 0 0">
        <Container position="relative" height={ILLUSTRATION_AREA_HEIGHT} flexShrink={0}>
          {illustration}
        </Container>
        <Stack flexGrow={1}>
          <Container height={COPY_TOP_GAP} flexShrink={0} />
          <Text size="lg" density="comfortable">
            {description}{' '}
            <ExternalLink
              href={learnMoreUrl}
              onClick={() => trackSetupTaskLearnMore(organization, task)}
            >
              {t('Learn more')}
            </ExternalLink>
          </Text>
        </Stack>
        <SetupTaskContext value={task}>{children}</SetupTaskContext>
      </Stack>
    </MotionStack>
  );
}

type Pixels = `${number}px`;

interface SetupTaskIllustrationProps {
  /**
   * Where the image sits in the design's pixels, measured from the top left of
   * the card's illustration area. It can reach outside the card.
   */
  height: Pixels;
  left: Pixels;
  src: string;
  top: Pixels;
  width: Pixels;
  cssTransform?: string;
}

export function SetupTaskIllustration({
  cssTransform,
  src,
  ...placement
}: SetupTaskIllustrationProps) {
  return (
    // Ignores the pointer so art that overflows a card never covers a button.
    <ScaledLayer position="absolute" inset="0" pointerEvents="none">
      <Container position="absolute" {...placement}>
        <TransformedImage
          src={src}
          alt=""
          height="100%"
          objectFit="contain"
          loading="eager"
          cssTransform={cssTransform}
        />
      </Container>
    </ScaledLayer>
  );
}

const ScaledLayer = styled(Container)`
  transform: scale(${CARD_SCALE});
  transform-origin: top left;
`;

interface SetupTaskButtonProps extends Pick<
  ButtonProps,
  'disabled' | 'onClick' | 'tooltipProps'
> {
  children: string;
  isPrimary: boolean;
  /**
   * Whether the task was already done when clicked, as when inviting another teammate.
   */
  isDone?: boolean;
}

/**
 * A card's action. It sends the card click event for the card it is in.
 */
export function SetupTaskButton({
  children,
  isDone = false,
  isPrimary,
  ...buttonProps
}: SetupTaskButtonProps) {
  const task = useContext(SetupTaskContext);
  if (task === null) {
    throw new Error('SetupTaskButton must be rendered inside a SetupTaskCard');
  }

  return (
    <Button
      variant={isPrimary ? 'primary' : 'secondary'}
      {...buttonProps}
      {...setupTaskButtonAnalytics({task, isPrimary, isDone})}
    >
      {children}
    </Button>
  );
}

export function SetupTaskPending() {
  return <Placeholder height={TASK_ACTION_HEIGHT} />;
}

interface SetupTaskConnectedProps {
  children: string;
}

export function SetupTaskConnected({children}: SetupTaskConnectedProps) {
  return (
    <Flex align="center" justify="center" gap="md" minHeight={TASK_ACTION_HEIGHT}>
      <IconCircleCheckmark size="sm" variant="success" />
      <Text bold variant="success">
        {children}
      </Text>
    </Flex>
  );
}

const TransformedImage = styled(Image)<{cssTransform?: string}>`
  transform: ${p => p.cssTransform};
`;

const MotionStack = motion.create(Stack);
