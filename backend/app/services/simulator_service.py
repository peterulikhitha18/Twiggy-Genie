import asyncio
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.models.order import Order, OrderStatusHistory

SIMULATOR_SEQUENCE: list[str] = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
]

_running_tasks: dict[UUID, asyncio.Task] = {}


async def advance_order_once(session: AsyncSession, order_id: UUID) -> str | None:
    """Advance an active order by one lifecycle stage if not DELIVERED or CANCELLED."""
    order = await session.get(Order, order_id)
    if order is None or order.status in ("DELIVERED", "CANCELLED"):
        return None

    try:
        idx = SIMULATOR_SEQUENCE.index(order.status)
    except ValueError:
        return None

    if idx + 1 >= len(SIMULATOR_SEQUENCE):
        return order.status

    next_status = SIMULATOR_SEQUENCE[idx + 1]
    order.status = next_status
    session.add(
        OrderStatusHistory(
            order_id=order.order_id,
            status=next_status,
            source="SIMULATOR",
            note=f"Order transitioned to {next_status}",
        )
    )
    await session.commit()
    return next_status


async def _run_order_simulator(order_id: UUID, stage_seconds: int) -> None:
    try:
        while True:
            await asyncio.sleep(stage_seconds)
            async with AsyncSessionLocal() as session:
                new_status = await advance_order_once(session, order_id)
                if new_status is None or new_status == "DELIVERED":
                    break
    except asyncio.CancelledError:
        return
    finally:
        _running_tasks.pop(order_id, None)


def schedule_order_progression(order_id: UUID) -> None:
    """Schedule background lifecycle progression for a newly placed order."""
    settings = get_settings()
    if settings.simulator_stage_seconds <= 0:
        return
    if order_id in _running_tasks:
        return
    try:
        loop = asyncio.get_running_loop()
        task = loop.create_task(
            _run_order_simulator(order_id, settings.simulator_stage_seconds)
        )
        _running_tasks[order_id] = task
    except RuntimeError:
        pass
