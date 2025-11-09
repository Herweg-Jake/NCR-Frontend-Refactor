from src.proxy.constants import ErrorCode
from src.exceptions import DetailedHTTPException, ServiceUnavailable

class ProxyCheckFailure(DetailedHTTPException):
    DETAIL = ErrorCode.SERVICE_CHECK_FAILED

class ProxyRestartFailure(DetailedHTTPException):
    DETAIL = ErrorCode.PROXY_RESTART_FAILED

class ProxyServiceUnavailable(ServiceUnavailable):
    DETAIL = ErrorCode.PROXY_SERVICE_DOWN
