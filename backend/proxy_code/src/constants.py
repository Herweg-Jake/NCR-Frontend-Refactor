from enum import Enum
from pydantic import BaseModel, Field

class Environment(str, Enum):
    LOCAL = "LOCAL"
    TESTING = "TESTING"
    STAGING = "STAGING"
    PRODUCTION = "PRODUCTION"

    @property
    def is_debug(self):
        return self in (self.LOCAL, self.STAGING, self.TESTING)

    @property
    def is_testing(self):
        return self == self.TESTING

    @property
    def is_deployed(self) -> bool:
        return self in (self.STAGING, self.PRODUCTION)

class ErrorResponse(BaseModel):
    """
    Standard error response model for API exceptions.

    Used to return human-readable error messages in cases such as:
    - service unavailability
    - validation failures
    - unexpected internal errors
    """
    detail: str = Field(..., example="an unexpected internal error has occurred", description="A description of the error.")