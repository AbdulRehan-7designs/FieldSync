"""Shared errors raised by language-model providers."""


class ModelProviderError(RuntimeError):
    """A model provider rejected, blocked, or failed to complete a request."""

    def __init__(self, message: str, *, kind: str = "upstream") -> None:
        super().__init__(message)
        self.kind = kind
