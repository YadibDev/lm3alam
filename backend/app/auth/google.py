from collections.abc import Mapping
from typing import Any

from authlib.integrations.base_client import OAuthError
from authlib.integrations.starlette_client import OAuth
from authlib.integrations.starlette_client.apps import StarletteOAuth2App
from fastapi import Request
from starlette.responses import RedirectResponse

from app.auth.settings import GoogleAuthSettings

GOOGLE_DISCOVERY_URL = (
    "https://accounts.google.com/.well-known/openid-configuration"
)


class GoogleIdentityError(ValueError):
    pass


def create_google_oauth(settings: GoogleAuthSettings) -> OAuth:
    oauth = OAuth()
    oauth.register(
        name="google",
        client_id=settings.client_id,
        client_secret=settings.client_secret,
        server_metadata_url=GOOGLE_DISCOVERY_URL,
        client_kwargs={"scope": "openid email profile"},
    )
    return oauth


async def build_google_login_redirect(
    request: Request,
    google_client: StarletteOAuth2App,
    settings: GoogleAuthSettings,
) -> RedirectResponse:
    # Without the prompt, Google silently takes the only account signed in on the browser.
    return await google_client.authorize_redirect(request, settings.redirect_uri, prompt="select_account")


async def validate_google_callback(
    request: Request,
    google_client: StarletteOAuth2App,
) -> Mapping[str, Any]:
    state = request.query_params.get("state")
    if not state:
        raise OAuthError(description='Missing "state" parameter')

    state_data = await google_client.framework.get_state_data(request.session, state)
    if not state_data or state_data.get("flow") != "authorize":
        raise OAuthError(description='Invalid "state" parameter')

    expected_nonce = state_data.get("nonce")
    if not expected_nonce:
        raise GoogleIdentityError("Missing OIDC nonce")

    token = await google_client.authorize_access_token(request)
    userinfo = token.get("userinfo")
    if not isinstance(userinfo, Mapping):
        raise GoogleIdentityError("Google did not return verified OIDC claims")
    if userinfo.get("nonce") != expected_nonce:
        raise GoogleIdentityError("Google ID token nonce does not match")
    return userinfo
