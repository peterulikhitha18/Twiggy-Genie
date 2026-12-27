from typing import Optional

from app.models.catalog import Dish


def is_dish_diet_compatible(
    veg_type: str, jain_friendly: bool, user_diet: Optional[str]
) -> bool:
    """
    Enforce approved diet compatibility rules:
    - jain: jain_friendly == True
    - veg: veg_type == 'veg'
    - eggetarian: veg_type in ('veg', 'egg')
    - nonveg: veg_type in ('veg', 'egg', 'nonveg')
    """
    if not user_diet:
        return True
    diet = user_diet.strip().lower()
    if diet == "jain":
        return bool(jain_friendly)
    if diet == "veg":
        return veg_type == "veg"
    if diet == "eggetarian":
        return veg_type in ("veg", "egg")
    if diet == "nonveg":
        return veg_type in ("veg", "egg", "nonveg")
    return False


def evaluate_dish_safety(
    dish: Dish,
    user_diet: Optional[str],
    user_allergens: list[str],
) -> tuple[bool, str, Optional[str], bool]:
    """
    Evaluate dish safety deterministically.
    Returns: (diet_compatible, safety_status, safety_reason, is_safe_for_user)
    Never claims a dish with unverified/empty allergen metadata is verified allergen-free.
    """
    diet_ok = is_dish_diet_compatible(dish.veg_type, dish.jain_friendly, user_diet)
    normalized_user_allergens = {a.strip().lower() for a in user_allergens if a.strip()}
    dish_allergens = {a.strip().lower() for a in (dish.allergens or []) if a.strip()}

    if not diet_ok:
        return False, "BLOCK", "DIET_VIOLATION", False

    matched_allergens = sorted(normalized_user_allergens & dish_allergens)
    if matched_allergens:
        return (
            True,
            "BLOCK",
            f"ALLERGEN_SAFETY_BLOCK:{','.join(matched_allergens)}",
            False,
        )

    if not dish.allergen_data_verified:
        if normalized_user_allergens:
            return True, "BLOCK", "ALLERGEN_DATA_UNVERIFIED_BLOCK", False
        return True, "WARN", "ALLERGEN_DATA_UNVERIFIED", False

    return True, "PASS", None, True
