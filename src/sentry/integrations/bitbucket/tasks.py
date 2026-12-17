from __future__ import annotations

import logging

from scm.errors import SCMCodedError
from taskbroker_client.retry import Retry

from sentry import options
from sentry.constants import ObjectStatus
from sentry.integrations.atlassian_forge.client import ForgeTokenAuth
from sentry.integrations.atlassian_forge.installation import (
    FORGE_INSTALLATION_PAYLOAD_TTL,
    decrypt_installation_payload,
    report_stale_forge_tokens,
    store_forge_installation,
    was_uninstalled_after,
)
from sentry.integrations.bitbucket.client import BitbucketApiClient
from sentry.integrations.models.integration import Integration
from sentry.integrations.services.integration import integration_service
from sentry.integrations.services.integration.model import RpcIntegration
from sentry.integrations.services.repository import repository_service
from sentry.integrations.services.repository.serial import serialize_repository
from sentry.integrations.types import IntegrationProviderSlug
from sentry.models.repository import Repository
from sentry.organizations.services.organization import organization_service
from sentry.organizations.services.organization.model import RpcOrganization
from sentry.plugins.providers.integration_repository import get_integration_repository_provider
from sentry.scm.errors import to_api_error
from sentry.shared_integrations.exceptions import ApiError
from sentry.silo.base import SiloMode
from sentry.tasks.base import instrumented_task
from sentry.taskworker.namespaces import integrations_control_tasks, integrations_tasks
from sentry.utils import redis
from sentry.utils.query import RangeQuerySetWrapper

logger = logging.getLogger(__name__)

PROVIDER = IntegrationProviderSlug.BITBUCKET.value
REPOSITORY_PROVIDER = f"integrations:{PROVIDER}"
# Set on repos the integration can't reach, so the backfill stops retrying them.
WEBHOOK_UNAVAILABLE_KEY = "webhook_backfill_skipped"
BACKFILL_CURSOR_KEY = "bitbucket:webhook-backfill:cursor"
BACKFILL_CURSOR_TTL_SECONDS = 30 * 24 * 60 * 60
# Repo ids each run looks at past the cursor, so a run's scan stays bounded when few repos qualify.
BACKFILL_SCAN_WINDOW = 100_000


@instrumented_task(
    name="sentry.integrations.bitbucket.tasks.sync_forge_installation",
    namespace=integrations_control_tasks,
    # Atlassian grants an installation's API access a little after the install event.
    retry=Retry(times=5, delay=60, on=(ApiError,)),
    expires=FORGE_INSTALLATION_PAYLOAD_TTL,
    silo_mode=SiloMode.CONTROL,
)
def sync_forge_installation(key_id: str, encrypted_payload: str) -> None:
    """Record a workspace's Forge installation and system token on its integration,
    creating the integration on the first install."""
    payload = decrypt_installation_payload(key_id, encrypted_payload)
    workspace_uuid = payload["workspace_uuid"]
    if was_uninstalled_after(
        PROVIDER, payload["installation_id"], payload["system_token_expires_at"]
    ):
        return

    # Forge integrations are keyed by workspace UUID. Connect ones are keyed by the
    # Connect clientKey, so a workspace that has both gets a separate Forge integration.
    integration = Integration.objects.get_or_none(provider=PROVIDER, external_id=workspace_uuid)
    if integration is None:
        workspace = BitbucketApiClient(
            ForgeTokenAuth(payload["system_token"]), base_url=payload["api_base_url"]
        ).get_workspace(workspace_uuid)
        slug = workspace["slug"]
        integration, _ = Integration.objects.get_or_create(
            provider=PROVIDER,
            external_id=workspace_uuid,
            defaults={
                "name": slug,
                "metadata": {
                    "domain_name": f"bitbucket.org/{slug}",
                    "icon": ((workspace.get("links") or {}).get("avatar") or {}).get("href"),
                    "uuid": workspace_uuid,
                    "type": "team",
                },
            },
        )

    store_forge_installation(
        integration,
        provider=PROVIDER,
        forge={
            "workspace_uuid": workspace_uuid,
            "installation_id": payload["installation_id"],
            "api_base_url": payload["api_base_url"],
            "system_token": payload["system_token"],
            "system_token_expires_at": payload["system_token_expires_at"],
        },
        identity_key="workspace_uuid",
    )


@instrumented_task(
    name="sentry.integrations.bitbucket.tasks.find_stale_forge_tokens",
    namespace=integrations_control_tasks,
    silo_mode=SiloMode.CONTROL,
    processing_deadline_duration=15 * 60,
)
def find_stale_forge_tokens() -> None:
    """Reports Bitbucket integrations whose Forge installation stopped refreshing its
    token, most likely because the app was uninstalled."""
    report_stale_forge_tokens(PROVIDER)


@instrumented_task(
    name="sentry.integrations.bitbucket.tasks.backfill_repository_webhooks",
    namespace=integrations_tasks,
    silo_mode=SiloMode.CELL,
    processing_deadline_duration=15 * 60,
)
def backfill_repository_webhooks() -> None:
    """Creates the repo webhooks that Bitbucket's hourly webhook limit kept us from creating.

    Each run looks at one window of repo ids past a cursor, and starts over after the last repo.
    """
    limit = options.get("bitbucket.webhook-backfill.hourly-limit")
    if limit <= 0:
        return
    client = redis.redis_clusters.get("default")
    start = int(client.get(BACKFILL_CURSOR_KEY) or 0)
    end = start + BACKFILL_SCAN_WINDOW
    # provider isn't indexed and config is JSON text, so bound the scan by primary key.
    window = Repository.objects.filter(
        id__gt=start, id__lte=end, provider=REPOSITORY_PROVIDER, status=ObjectStatus.ACTIVE
    )
    repos: list[Repository] = []
    for repo in RangeQuerySetWrapper(window, step=1000):
        if _needs_webhook(repo):
            repos.append(repo)
            if len(repos) == limit:
                break
    cursor = repos[-1].id if len(repos) == limit else end

    integrations: dict[int, RpcIntegration | None] = {}
    organizations: dict[int, RpcOrganization | None] = {}
    failed_integrations: set[int] = set()
    for repo in repos:
        integration_id = repo.integration_id
        if integration_id is None or integration_id in failed_integrations:
            continue
        if integration_id not in integrations:
            integrations[integration_id] = integration_service.get_integration(
                integration_id=integration_id, status=ObjectStatus.ACTIVE
            )
        if repo.organization_id not in organizations:
            organizations[repo.organization_id] = organization_service.get(id=repo.organization_id)
        integration = integrations[integration_id]
        organization = organizations[repo.organization_id]
        if integration is None or organization is None:
            continue

        try:
            get_integration_repository_provider(integration).on_create_repository(
                serialize_repository(repo), organization
            )
        except Exception as e:
            status = _error_status(e)
            if status == 429:
                # The limit may cover every workspace, so retry this repo on the next run.
                cursor = repo.id - 1
                break
            if status in (403, 404):
                repository_service.update_repository_config(
                    organization_id=repo.organization_id,
                    id=repo.id,
                    config_updates={WEBHOOK_UNAVAILABLE_KEY: status},
                    expected_config={"webhook_id": None},
                )
                continue
            logger.warning(
                "bitbucket.webhook_backfill.failed",
                exc_info=True,
                extra={
                    "organization_id": repo.organization_id,
                    "integration_id": integration_id,
                    "repository_id": repo.id,
                },
            )
            failed_integrations.add(integration_id)

    last_id = Repository.objects.order_by("-id").values_list("id", flat=True).first() or 0
    if cursor >= last_id:
        client.delete(BACKFILL_CURSOR_KEY)
    else:
        client.set(BACKFILL_CURSOR_KEY, cursor, ex=BACKFILL_CURSOR_TTL_SECONDS)


def _needs_webhook(repo: Repository) -> bool:
    return not repo.config.get("webhook_id") and not repo.config.get(WEBHOOK_UNAVAILABLE_KEY)


def _error_status(error: BaseException | None) -> int | None:
    # on_create_repository re-raises Bitbucket errors as IntegrationError, so read the
    # status from the error it wraps.
    while error is not None:
        if isinstance(error, ApiError):
            return error.code
        if isinstance(error, SCMCodedError):
            return to_api_error(error).code
        error = error.__cause__ or error.__context__
    return None
