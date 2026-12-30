"""The shapes the phone access routes send and receive."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class LanNetwork(BaseModel):
    address: str
    netmask: str
    name: str


class LanCode(BaseModel):
    """The current code, without its secret part: that is only inside `pair_url`."""

    created_at: str
    expires_at: str
    uses: int


class LanRights(BaseModel):
    ask: bool
    change: bool


class LanRefused(BaseModel):
    ip: str
    at: str
    why: str


class LanDevice(BaseModel):
    id: int
    name: str
    user_agent: str | None = None
    ip: str | None = None
    paired_at: str
    last_seen_at: str | None = None
    expires_at: str
    revoked_at: str | None = None
    requests: int = 0
    documents: int = 0
    bytes_sent: int = 0


class LanStatus(BaseModel):
    """Everything the Devices page shows."""

    on: bool
    error: str = ""
    off_reason: str = ""
    network: LanNetwork | None = None
    address: str | None = None
    pair_url: str | None = Field(default=None, description="The address the QR code holds. Only while a code is valid.")
    code: LanCode | None = None
    code_minutes: int
    session_hours: int
    session_hour_choices: list[int]
    rights: LanRights
    shared_roots: list[str]
    page_served: bool = Field(description="False when only the API runs here, so a device would get no page.")
    port: int
    started_at: str | None = None
    open_connections: int = 0
    refused: int = 0
    last_refused: LanRefused | None = None
    devices: list[LanDevice]
    now: str


LanAction = Literal["on", "off", "code", "revoke", "revoke-all", "forget", "hours", "ask", "change", "share"]


class LanActionRequest(BaseModel):
    """One action from the Devices page. Which other fields are needed depends on `action`."""

    action: LanAction
    id: int | None = Field(default=None, description="The device, for `revoke`.")
    hours: int | None = Field(default=None, description="How long a device stays connected, for `hours`.")
    allow: bool | None = Field(default=None, description="On or off, for `ask`, `change` and `share`.")
    root: str | None = Field(default=None, description="The folder, for `share`.")


class DeviceInfo(BaseModel):
    """Whether the page is open on a device, and what it may do there."""

    device: bool
    can_ask: bool
    can_change: bool
