import httpx
import pytest

from app import geocode


@pytest.fixture(autouse=True)
def no_photon(monkeypatch):
    """Tests never call the real Photon server: by default it is unreachable (so /suggest
    falls back to the demo addresses); a test can put a fake geocode._photon in its place."""
    def unreachable(q, city):
        raise httpx.ConnectError("Photon is not called in tests")
    monkeypatch.setattr(geocode, "_photon", unreachable)
    geocode._suggest_cache.clear()
    yield
    geocode._suggest_cache.clear()
