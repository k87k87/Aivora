from typing import Optional
import httpx

_client: Optional[httpx.AsyncClient] = None

def get_http_client() -> httpx.AsyncClient:
    """
    Returns a high-performance persistent HTTP connection pool.
    Reuses open TCP sockets and TLS sessions across search API calls.
    """
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(20.0, connect=10.0),
            limits=httpx.Limits(max_keepalive_connections=50, max_connections=100)
        )
    return _client
