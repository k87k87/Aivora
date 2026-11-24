from abc import ABC, abstractmethod
from typing import Dict, Any
from app.models import BusinessInput

class ChannelAdapter(ABC):
    channel_id: str
    channel_name: str

    @abstractmethod
    async def run(
        self, 
        prompt: str, 
        business: BusinessInput,
        bypass_cache: bool = False
    ) -> Dict[str, Any]:
        """
        Executes the search for this channel and returns a standardized result dictionary:
        {
            "channel": str,
            "prompt": str,
            "found": bool,
            "rank": Optional[int],
            "rank_type": Optional[str],  # "local_pack", "organic", "ai_citation", or "not_found"
            "source_url": Optional[str],
            "matched_name": Optional[str],
            "match_score": Optional[float],
            "competitors": List[str],
            "competitors_detail": List[Dict[str, Any]],
            "raw_text": Optional[str],
            "error": Optional[str]
        }
        """
        pass
