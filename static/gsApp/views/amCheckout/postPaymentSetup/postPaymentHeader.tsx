import {IconSentry} from '@sentry/icons/sentry';

import {Container, Flex, Stack} from '@sentry/scraps/layout';

// Three cards and the gaps between them.
export const SETUP_PAGE_WIDTH = '1092px';

// The height of a button, so the mark stays put whether or not there is an action.
const HEADER_HEIGHT = '36px';
const HEADER_TOP_SPACE = '48px';

interface PostPaymentHeaderProps {
  action?: React.ReactNode;
}

export function PostPaymentHeader({action}: PostPaymentHeaderProps) {
  return (
    <Stack as="header" align="center" padding="0 2xl 2xl">
      <Container height={HEADER_TOP_SPACE} />
      <Flex
        width="100%"
        maxWidth={SETUP_PAGE_WIDTH}
        minHeight={HEADER_HEIGHT}
        align="center"
        justify="between"
      >
        <IconSentry size="xl" />
        {action}
      </Flex>
    </Stack>
  );
}
