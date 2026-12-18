from abc import ABC, abstractmethod
from typing import Any, Dict


class BasePipeline(ABC):
    """Abstract base class for Vision AI pipelines."""

    @property
    @abstractmethod
    def name(self) -> str:
        """Pipeline module identifier."""
        raise NotImplementedError

    @abstractmethod
    def is_ready(self) -> bool:
        """Return whether the pipeline models are loaded and ready."""
        raise NotImplementedError

    def info(self) -> Dict[str, Any]:
        """Return metadata about the pipeline for health checks."""
        return {
            "name": self.name,
            "ready": self.is_ready(),
        }

