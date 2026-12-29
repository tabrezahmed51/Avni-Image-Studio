import type { AIProvider } from '../types/aiIntegration.types';
import { PROVIDER_DESCRIPTIONS } from '../services/providerRegistry';

const DOCS_LINKS: Partial<Record<AIProvider, string>> = {
  openrouter: 'https://openrouter.ai/keys',
  openai: 'https://platform.openai.com/api-keys',
  gemini: 'https://aistudio.google.com/apikey',
  huggingface: 'https://huggingface.co/settings/tokens',
  grok: 'https://console.x.ai',
  qwen: 'https://dashscope.console.aliyun.com/apiKey',
  comfyui: 'https://github.com/comfyanonymous/ComfyUI',
  nvidia: 'https://build.nvidia.com/settings/api-keys',
  cheaperinference: 'https://platform.cheaperinference.com/dashboard/keys',
  anthropic: 'https://console.anthropic.com/settings/keys',
  mistral: 'https://console.mistral.ai/api-keys',
  deepseek: 'https://platform.deepseek.com/api_keys',
  gpt4all: 'https://api.gpt4all.ai/v1',
  stability: 'https://platform.stability.ai/account/keys',
  suno: 'https://suno.com',
  ollama: 'https://ollama.com/settings/keys',
};

const PROVIDER_NOTES: Partial<Record<AIProvider, string>> = {
  gemini: 'Key must start with "AIza". Get it from Google AI Studio (not Google Cloud Console). Used via query param — no bearer header needed.',
  openrouter: 'Key must start with "sk-or-". Paste your key to auto-validate and load 100+ live models with pricing.',
  openai: 'Key starts with "sk-". Image generation uses GPT Image 1 / DALL·E 3.',
  huggingface: 'Use your access token (hf_...). Defaults to https://api.huggingface.co/v1 or set a custom Inference Endpoint URL.',
  grok: 'xAI API key. Image generation support may require grok-2-image model.',
  comfyui: 'Self-hosted only. Enter your local/remote ComfyUI URL (e.g. http://localhost:8188).',
  qwen: 'DashScope API key from Aliyun console. Image editing uses Qwen-VL-Max model.',
  nvidia: 'Paste your NVIDIA NIM API key (nvapi-...) from build.nvidia.com to auto-validate.',
  cheaperinference: 'Paste your CheaperInference key from platform.cheaperinference.com/dashboard/keys.',
  anthropic: 'Paste your Anthropic (Claude) API key (sk-ant-...) for Claude Sonnet / Haiku.',
  mistral: 'Paste your Mistral AI API key for Mistral Large & Pixtral Vision.',
  deepseek: 'Paste your DeepSeek API key for DeepSeek V3 & R1.',
  gpt4all: 'Enter your GPT4All API key or custom endpoint.',
  stability: 'Paste your Stability AI key (sk-...) for Stable Image Ultra, Core, and SD 3.5.',
  suno: 'Paste your Suno API key for audio/music inspiration workflows.',
  ollama: 'Paste your Ollama Cloud API key for https://api.ollama.com/v1.',
};

interface ProviderHelpTextProps {
  provider: AIProvider;
}

export default function ProviderHelpText({ provider }: ProviderHelpTextProps) {
  const desc = PROVIDER_DESCRIPTIONS[provider];
  const link = DOCS_LINKS[provider];
  const note = PROVIDER_NOTES[provider];

  return (
    <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-secondary/40 border border-border/30">
      <span className="text-base mt-0.5">ℹ️</span>
      <div className="space-y-1">
        <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
        {note && (
          <p className="text-[11px] text-amber-300/80 leading-relaxed">{note}</p>
        )}
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-primary hover:underline mt-0.5 inline-block"
          >
            Get API key →
          </a>
        )}
      </div>
    </div>
  );
}
