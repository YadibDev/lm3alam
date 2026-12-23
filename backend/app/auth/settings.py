import os
from dataclasses import dataclass
from typing import Mapping
from urllib.parse import urlsplit


class AuthConfigurationError(ValueError):
    pass


@dataclass(frozen=True)
class GoogleAuthSettings:
    client_id: str
    client_secret: str
    redirect_uri: str
    session_secret: str
    session_days: int

    @classmethod
    def from_env(
        cls,
        environment: Mapping[str, str] | None = None,
    ) -> "GoogleAuthSettings":
        values = os.environ if environment is None else environment
        required = (
            "GOOGLE_CLIENT_ID",
            "GOOGLE_CLIENT_SECRET",
            "GOOGLE_REDIRECT_URI",
            "AUTH_SESSION_SECRET",
        )
        missing = [key for key in required if not values.get(key)]
        if missing:
            raise AuthConfigurationError(
                f"Missing required authentication configuration: {', '.join(missing)}"
            )

        redirect_uri = values["GOOGLE_REDIRECT_URI"]
        address = urlsplit(redirect_uri)
        # Plain HTTP only on the developer's own computer (`ng serve`), as Google does.
        if address.scheme != "https" and (address.scheme, address.hostname) != (
            "http",
            "localhost",
        ):
            raise AuthConfigurationError("GOOGLE_REDIRECT_URI must use HTTPS")

        session_secret = values["AUTH_SESSION_SECRET"]
        if len(session_secret.encode("utf-8")) < 32:
            raise AuthConfigurationError(
                "AUTH_SESSION_SECRET must be at least 32 bytes"
            )

        try:
            session_days = int(values.get("AUTH_SESSION_DAYS", "7"))
        except ValueError as error:
            raise AuthConfigurationError(
                "AUTH_SESSION_DAYS must be a positive integer"
            ) from error
        if session_days < 1:
            raise AuthConfigurationError("AUTH_SESSION_DAYS must be a positive integer")

        return cls(
            client_id=values["GOOGLE_CLIENT_ID"],
            client_secret=values["GOOGLE_CLIENT_SECRET"],
            redirect_uri=redirect_uri,
            session_secret=session_secret,
            session_days=session_days,
        )
