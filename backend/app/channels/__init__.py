from app.channels.base import ChannelAdapter
from app.channels.google_serper import GoogleSerperChannel
from app.channels.ai_proxy import AIProxyChannel
from app.channels.chatgpt_stub import ChatGPTChannel
from app.channels.claude_stub import ClaudeChannel

def get_channel_adapter(channel_id: str) -> ChannelAdapter:
    adapters = {
        "google": GoogleSerperChannel(),
        "ai_proxy": AIProxyChannel(),
        "chatgpt": ChatGPTChannel(),
        "claude": ClaudeChannel(),
    }
    return adapters.get(channel_id, GoogleSerperChannel())
