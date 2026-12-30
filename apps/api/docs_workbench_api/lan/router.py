"""The routes behind the Devices page, and the one route a device may ask about itself."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from . import device_scope
from .constants import LOCAL_HOSTNAMES, SESSION_HOURS
from .models import DeviceInfo, LanActionRequest, LanStatus
from .service import LanAccess

PC_ONLY_DETAIL = "Devices are managed on the PC that docs-workbench runs on."

router = APIRouter(tags=["devices"])


def lan_access(request: Request) -> LanAccess:
    """The app's one LanAccess, made on first use."""
    state = request.app.state
    access: LanAccess | None = getattr(state, "lan", None)
    if access is None:
        access = state.lan = LanAccess(request.app)
    return access


def require_this_pc(request: Request) -> None:
    """Refuse a device, and refuse a request that reached the app under another host name."""
    if device_scope.current() is not None or request.url.hostname not in LOCAL_HOSTNAMES:
        raise HTTPException(status_code=403, detail=PC_ONLY_DETAIL)


Access = Annotated[LanAccess, Depends(lan_access)]
ThisPcOnly = Depends(require_this_pc)


def _needs(value: object, field: str) -> None:
    if value is None:
        raise HTTPException(status_code=400, detail=f"This action needs `{field}`.")


async def _apply(access: LanAccess, body: LanActionRequest) -> None:
    """Carry out one action from the Devices page."""
    action = body.action
    if action == "on":
        problem = await access.turn_on()
        if problem:
            raise HTTPException(status_code=409, detail=problem)
    elif action == "off":
        await access.turn_off()
    elif action == "code":
        access.store.new_code()
    elif action == "revoke":
        _needs(body.id, "id")
        access.revoke(body.id)
    elif action == "revoke-all":
        access.revoke(None)
    elif action == "forget":
        access.store.forget_ended()
    elif action == "hours":
        if body.hours not in SESSION_HOURS:
            raise HTTPException(status_code=400, detail=f"`hours` must be one of {list(SESSION_HOURS)}.")
        access.store.set_session_hours(body.hours)
    elif action in ("ask", "change"):
        _needs(body.allow, "allow")
        access.store.set_right(action, bool(body.allow))
    elif action == "share":
        _needs(body.allow, "allow")
        _needs(body.root, "root")
        access.set_shared(str(body.root), bool(body.allow))


@router.get("/api/lan", response_model=LanStatus, dependencies=[ThisPcOnly])
async def lan_status(access: Access) -> LanStatus:
    """What the Devices page shows: on or off, the code, the switches and every device."""
    return await access.status()


@router.post("/api/lan", response_model=LanStatus, dependencies=[ThisPcOnly])
async def lan_action(body: LanActionRequest, access: Access) -> LanStatus:
    """Turn access on or off, make a code, remove a device, or change a switch."""
    await _apply(access, body)
    return await access.status()


@router.get("/api/device", response_model=DeviceInfo)
def device_info() -> DeviceInfo:
    """Whether this page is open on a phone or tablet, and what it may do there."""
    scope = device_scope.current()
    if scope is None:
        return DeviceInfo(device=False, can_ask=True, can_change=True)
    return DeviceInfo(device=True, can_ask=scope.can_ask, can_change=scope.can_change)
