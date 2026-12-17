from __future__ import annotations

from unittest.mock import patch

import meteorjson as orjson
import responses
from cryptography.fernet import Fernet
from django.core.cache import cache

from sentry.constants import ObjectStatus
from sentry.integrations.atlassian_forge.installation import (
    FORGE_SYSTEM_TOKEN_MIN_TTL,
    uninstalled_cache_key,
)
from sentry.integrations.bitbucket.tasks import (
    BACKFILL_CURSOR_KEY,
    backfill_repository_webhooks,
    sync_forge_installation,
)
from sentry.integrations.models.integration import Integration
from sentry.models.repository import Repository
from sentry.silo.base import SiloMode
from sentry.testutils.cases import TestCase
from sentry.testutils.helpers.options import override_options
from sentry.testutils.silo import assume_test_silo_mode, cell_silo_test, control_silo_test
from sentry.utils import redis

WORKSPACE_UUID = "{b7ea02c9-0871-4858-a2a6-a190d7de977c}"
INSTALLATION_ID = "ari:cloud:ecosystem::installation/test"
API_BASE_URL = "https://api.bitbucket.org"
SYSTEM_TOKEN = "opaque-system-token"
SYSTEM_TOKEN_EXPIRES_AT = 1900000000
WORKSPACE_URL = f"{API_BASE_URL}/2.0/workspaces/{WORKSPACE_UUID}"


@control_silo_test
class SyncForgeInstallationTest(TestCase):
    def setUp(self) -> None:
        super().setUp()
        cache.clear()
        self.fernet = Fernet(Fernet.generate_key())

    def sync(self, system_token_expires_at: int = SYSTEM_TOKEN_EXPIRES_AT) -> None:
        payload = {
            "app_id": "ari:cloud:ecosystem::app/test",
            "installation_id": INSTALLATION_ID,
            "workspace_uuid": WORKSPACE_UUID,
            "api_base_url": API_BASE_URL,
            "system_token": SYSTEM_TOKEN,
            "system_token_expires_at": system_token_expires_at,
        }
        with patch(
            "sentry.integrations.atlassian_forge.installation.FernetKeyStore.get_fernet_for_key_id",
            return_value=self.fernet,
        ):
            sync_forge_installation("key", self.fernet.encrypt(orjson.dumps(payload)).decode())

    def forge_metadata(
        self, system_token_expires_at: int = SYSTEM_TOKEN_EXPIRES_AT
    ) -> dict[str, object]:
        return {
            "workspace_uuid": WORKSPACE_UUID,
            "installation_id": INSTALLATION_ID,
            "api_base_url": API_BASE_URL,
            "system_token": SYSTEM_TOKEN,
            "system_token_expires_at": system_token_expires_at,
        }

    @responses.activate
    def test_creates_integration_keyed_by_workspace_uuid(self) -> None:
        responses.get(
            WORKSPACE_URL,
            json={
                "uuid": WORKSPACE_UUID,
                "slug": "acme",
                "links": {"avatar": {"href": "https://bitbucket.org/acme/avatar"}},
            },
        )

        self.sync()

        integration = Integration.objects.get(provider="bitbucket", external_id=WORKSPACE_UUID)
        assert integration.name == "acme"
        assert integration.metadata == {
            "domain_name": "bitbucket.org/acme",
            "icon": "https://bitbucket.org/acme/avatar",
            "uuid": WORKSPACE_UUID,
            "type": "team",
            "forge": self.forge_metadata(),
        }
        assert not integration.organizationintegration_set.exists()
        assert responses.calls[0].request.headers["Authorization"] == f"Bearer {SYSTEM_TOKEN}"

    @responses.activate
    def test_refreshes_token_on_existing_integration(self) -> None:
        integration = self.create_provider_integration(
            provider="bitbucket",
            external_id=WORKSPACE_UUID,
            name="acme",
            metadata={"domain_name": "bitbucket.org/acme", "forge": self.forge_metadata()},
        )

        self.sync(system_token_expires_at=SYSTEM_TOKEN_EXPIRES_AT + 3600)
        # A delayed retry with an older token doesn't replace the newer one.
        self.sync()

        integration.refresh_from_db()
        assert integration.metadata["forge"] == self.forge_metadata(SYSTEM_TOKEN_EXPIRES_AT + 3600)
        assert not responses.calls

    def test_ignores_sync_queued_before_uninstall(self) -> None:
        integration = self.create_provider_integration(
            provider="bitbucket",
            external_id=WORKSPACE_UUID,
            status=ObjectStatus.DISABLED,
            metadata={"domain_name": "bitbucket.org/acme"},
        )
        cache.set(
            uninstalled_cache_key("bitbucket", INSTALLATION_ID),
            SYSTEM_TOKEN_EXPIRES_AT - FORGE_SYSTEM_TOKEN_MIN_TTL,
            60,
        )

        self.sync()

        integration.refresh_from_db()
        assert integration.status == ObjectStatus.DISABLED
        assert "forge" not in integration.metadata


@cell_silo_test
class BackfillRepositoryWebhooksTest(TestCase):
    def setUp(self) -> None:
        super().setUp()
        redis.redis_clusters.get("default").delete(BACKFILL_CURSOR_KEY)
        self.integration, _ = self.create_provider_integration_for(
            self.organization,
            self.user,
            provider="bitbucket",
            external_id="connect:1234567",
            name="acme",
            metadata={
                "base_url": "https://api.bitbucket.org",
                "shared_secret": "234567890",
                "subject": "connect:1234567",
            },
        )
        self.first = self.create_bitbucket_repo("acme/first")
        self.second = self.create_bitbucket_repo("acme/second")
        self.hooked = self.create_bitbucket_repo("acme/hooked", webhook_id="{existing}")

    def create_bitbucket_repo(self, name: str, webhook_id: str | None = None) -> Repository:
        repo = self.create_repo(
            name=name, provider="integrations:bitbucket", integration_id=self.integration.id
        )
        config: dict[str, str] = {"name": name}
        if webhook_id:
            config["webhook_id"] = webhook_id
        repo.update(config=config)
        return repo

    def add_hook_response(self, repo: Repository, status: int = 201) -> None:
        responses.post(
            f"https://api.bitbucket.org/2.0/repositories/{repo.name}/hooks",
            status=status,
            json={
                "uuid": f"{{{repo.name}}}",
                "url": f"http://testserver/extensions/bitbucket/organizations/{self.organization.id}/webhook/",
                "events": ["pullrequest:fulfilled", "repo:push"],
                "active": True,
            },
        )

    def config(self, repo: Repository) -> dict[str, object]:
        repo.refresh_from_db()
        return repo.config

    def cursor(self) -> str | None:
        return redis.redis_clusters.get("default").get(BACKFILL_CURSOR_KEY)

    @responses.activate
    def test_does_nothing_while_off(self) -> None:
        backfill_repository_webhooks()

        assert not responses.calls
        assert self.cursor() is None

    @responses.activate
    def test_creates_missing_webhooks_and_starts_over(self) -> None:
        self.add_hook_response(self.first)
        self.add_hook_response(self.second)

        with override_options({"bitbucket.webhook-backfill.hourly-limit": 10}):
            backfill_repository_webhooks()

        assert self.config(self.first)["webhook_id"] == "{acme/first}"
        assert self.config(self.second)["webhook_id"] == "{acme/second}"
        assert self.config(self.hooked)["webhook_id"] == "{existing}"
        assert len(responses.calls) == 2
        assert self.cursor() is None

    @responses.activate
    def test_stops_at_the_hourly_limit(self) -> None:
        self.add_hook_response(self.first)

        with override_options({"bitbucket.webhook-backfill.hourly-limit": 1}):
            backfill_repository_webhooks()

        assert len(responses.calls) == 1
        assert "webhook_id" not in self.config(self.second)
        assert self.cursor() == str(self.first.id)

    @responses.activate
    def test_continues_from_the_cursor_until_it_wraps(self) -> None:
        self.add_hook_response(self.first)
        self.add_hook_response(self.second)

        with override_options({"bitbucket.webhook-backfill.hourly-limit": 1}):
            backfill_repository_webhooks()
            backfill_repository_webhooks()
            backfill_repository_webhooks()

        assert self.config(self.second)["webhook_id"] == "{acme/second}"
        assert len(responses.calls) == 2
        assert self.cursor() is None

    @responses.activate
    def test_stops_when_rate_limited(self) -> None:
        self.add_hook_response(self.first, status=429)

        with override_options({"bitbucket.webhook-backfill.hourly-limit": 10}):
            backfill_repository_webhooks()

        assert len(responses.calls) == 1
        assert "webhook_id" not in self.config(self.first)
        assert self.cursor() == str(self.first.id - 1)

    @responses.activate
    def test_skips_repos_it_cannot_reach(self) -> None:
        self.add_hook_response(self.first, status=404)
        self.add_hook_response(self.second)

        with override_options({"bitbucket.webhook-backfill.hourly-limit": 10}):
            backfill_repository_webhooks()
            backfill_repository_webhooks()

        assert self.config(self.first)["webhook_backfill_skipped"] == 404
        assert self.config(self.second)["webhook_id"] == "{acme/second}"
        assert len(responses.calls) == 2

    @responses.activate
    def test_skips_repos_of_disabled_integrations(self) -> None:
        with assume_test_silo_mode(SiloMode.CONTROL):
            self.integration.update(status=ObjectStatus.DISABLED)

        with override_options({"bitbucket.webhook-backfill.hourly-limit": 10}):
            backfill_repository_webhooks()

        assert not responses.calls
