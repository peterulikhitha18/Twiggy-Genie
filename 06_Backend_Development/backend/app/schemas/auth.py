from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

DietType = Literal["veg", "jain", "eggetarian", "nonveg"]


class SignupRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    full_name: Optional[str] = Field(default=None, max_length=120)
    diet: DietType = "veg"
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(default="Bengaluru", min_length=1, max_length=64)
    budget_inr: Optional[int | float] = Field(default=None, ge=0)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class UserProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: UUID
    email: Optional[str] = None
    full_name: Optional[str] = None
    diet: DietType
    allergens: list[str]
    city: str
    budget_paise: Optional[int] = None
    budget_inr: Optional[float] = None
    is_eval_user: bool
    created_at: datetime

    @classmethod
    def from_orm_user(cls, user) -> "UserProfileOut":
        return cls(
            user_id=user.user_id,
            email=user.email,
            full_name=user.full_name,
            diet=user.diet,
            allergens=list(user.allergens or []),
            city=user.city,
            budget_paise=user.budget_paise,
            budget_inr=(
                round(user.budget_paise / 100.0, 2)
                if user.budget_paise is not None
                else None
            ),
            is_eval_user=user.is_eval_user,
            created_at=user.created_at,
        )


class AuthResponse(BaseModel):
    user_id: UUID
    token: str
    profile: UserProfileOut


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=120)
    diet: Optional[DietType] = None
    allergens: Optional[list[str]] = None
    city: Optional[str] = Field(default=None, min_length=1, max_length=64)
    budget_inr: Optional[int | float] = Field(default=None, ge=0)


class EvalTokenRequest(BaseModel):
    diet: DietType
    allergens: list[str] = Field(default_factory=list)
    city: str = Field(min_length=1, max_length=64)
    budget: Optional[int | float] = Field(default=None, ge=0)


class EvalTokenResponse(BaseModel):
    token: str


class AddressCreate(BaseModel):
    label: str = Field(default="Default", min_length=1, max_length=64)
    address_line: str = Field(min_length=1, max_length=500)
    city: str = Field(min_length=1, max_length=64)
    pincode: Optional[str] = Field(default=None, max_length=16)
    lat: float = Field(ge=-90.0, le=90.0)
    lng: float = Field(ge=-180.0, le=180.0)
    is_default: bool = False


class AddressUpdate(BaseModel):
    label: Optional[str] = Field(default=None, min_length=1, max_length=64)
    address_line: Optional[str] = Field(default=None, min_length=1, max_length=500)
    city: Optional[str] = Field(default=None, min_length=1, max_length=64)
    pincode: Optional[str] = Field(default=None, max_length=16)
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lng: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    is_default: Optional[bool] = None


class AddressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    address_id: UUID
    user_id: UUID
    label: str
    address_line: str
    city: str
    pincode: Optional[str] = None
    lat: float
    lng: float
    is_default: bool
    created_at: datetime
