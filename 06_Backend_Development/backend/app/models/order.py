import uuid
from datetime import datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, JSONType


class OrderPreview(Base):
    """Single-use, expiring order preview bound to exact user, cart_hash, address, and amount."""

    __tablename__ = "order_previews"
    __table_args__ = (
        CheckConstraint(
            "grand_total_paise >= 0", name="ck_order_previews_total_non_negative"
        ),
        CheckConstraint(
            "status IN ('PENDING', 'USED', 'EXPIRED', 'INVALIDATED')",
            name="ck_order_previews_status_valid",
        ),
        Index(
            "ix_order_previews_user_status_exp", "user_id", "status", "expires_at"
        ),
    )

    confirmation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.user_id", ondelete="CASCADE"),
        nullable=False,
    )
    restaurant_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("restaurants.id"), nullable=False
    )
    delivery_address_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("delivery_addresses.address_id", ondelete="RESTRICT"),
        nullable=False,
    )
    cart_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    cart_snapshot: Mapped[list[dict]] = mapped_column(JSONType, nullable=False)
    delivery_address_snapshot: Mapped[dict] = mapped_column(JSONType, nullable=False)
    price_breakdown: Mapped[dict] = mapped_column(JSONType, nullable=False)
    grand_total_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_eta_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    requires_high_value_reconfirmation: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    high_value_reconfirmed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    status: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default="PENDING",
        server_default=text("'PENDING'"),
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    used_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    user: Mapped["User"] = relationship(back_populates="order_previews")
    order: Mapped[Optional["Order"]] = relationship(
        back_populates="preview", uselist=False
    )


class Order(Base):
    """Committed customer order with transactional idempotency and 1:1 confirmation_id."""

    __tablename__ = "orders"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')",
            name="ck_orders_status_valid",
        ),
        Index("ix_orders_user_placed_at", "user_id", "placed_at"),
    )

    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.user_id"), nullable=False
    )
    confirmation_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("order_previews.confirmation_id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )
    idempotency_key: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False
    )
    restaurant_id: Mapped[str] = mapped_column(
        String(16), ForeignKey("restaurants.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="PLACED",
        server_default=text("'PLACED'"),
    )
    delivery_address_snapshot: Mapped[dict] = mapped_column(JSONType, nullable=False)
    price_breakdown: Mapped[dict] = mapped_column(JSONType, nullable=False)
    grand_total_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    estimated_eta_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    placed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    user: Mapped["User"] = relationship(back_populates="orders")
    preview: Mapped["OrderPreview"] = relationship(back_populates="order")
    items: Mapped[list["OrderItem"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )
    status_history: Mapped[list["OrderStatusHistory"]] = relationship(
        back_populates="order", cascade="all, delete-orphan"
    )


class OrderItem(Base):
    """Immutable dish snapshot inside a placed order."""

    __tablename__ = "order_items"

    order_item_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("orders.order_id", ondelete="CASCADE"),
        nullable=False,
    )
    dish_id: Mapped[str] = mapped_column(String(16), nullable=False)
    dish_name_snapshot: Mapped[str] = mapped_column(String(150), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_paise: Mapped[int] = mapped_column(Integer, nullable=False)
    line_total_paise: Mapped[int] = mapped_column(Integer, nullable=False)

    order: Mapped["Order"] = relationship(back_populates="items")


class OrderStatusHistory(Base):
    """Audit log of order lifecycle transitions (USER, SIMULATOR, SYSTEM)."""

    __tablename__ = "order_status_history"

    history_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    order_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("orders.order_id", ondelete="CASCADE"),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    source: Mapped[str] = mapped_column(String(24), nullable=False)
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    order: Mapped["Order"] = relationship(back_populates="status_history")
