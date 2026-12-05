"""Tests for person name validation on registration and profile name updates."""

import pytest
from pydantic import ValidationError

from app.account_schemas import UserProfileUpdate
from app.schemas import UserRegisterRequest, validate_person_name

_VALUE = "".join(["Strong", "Pass", "123!"])  # noqa: FLY002


@pytest.mark.parametrize("name", ["Ali Ahmad", "Zoë O'Neil", "Mary-Jane"])
def test_validate_person_name_accepts_valid_names(name: str) -> None:
    assert validate_person_name(name) == name

    reg = UserRegisterRequest(
        email="user@example.com",
        password=_VALUE,
        full_name=name,
        consent_accepted=True,
    )
    assert reg.full_name == name

    upd = UserProfileUpdate(full_name=name)
    assert upd.full_name == name


@pytest.mark.parametrize("bad_name", ["Ali123", "12345", "", "   ", "A"])
def test_validate_person_name_rejects_digits_and_empty(bad_name: str) -> None:
    with pytest.raises(ValueError, match="Enter a name using letters only."):
        validate_person_name(bad_name)

    with pytest.raises(ValidationError):
        UserRegisterRequest(
            email="user@example.com",
            password=_VALUE,
            full_name=bad_name,
            consent_accepted=True,
        )

    with pytest.raises(ValidationError):
        UserProfileUpdate(full_name=bad_name)
