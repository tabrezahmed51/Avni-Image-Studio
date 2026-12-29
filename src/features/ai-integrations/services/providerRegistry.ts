import type { AIProvider, ProviderCapabilities, ProviderConfig, ModelOption, AIFeature } from '../types/aiIntegration.types';

// ─── Model presets per provider (with transparent pricing) ────────────
const OPENROUTER_MODELS: ModelOption[] = [
  { id: 'google/gemini-2.5-flash-image', label: 'Gemini 2.5 Flash Image', feature: ['text_to_image', 'image_edit', 'image_to_image'], price: '$0.039 / img', isDefault: true, supportsImageInput: true, supportsImageOutput: true },
  { id: 'openai/gpt-image-1.5', label: 'GPT Image 1.5', feature: ['text_to_image', 'image_edit', 'image_to_image'], price: '$0.04 / img', supportsImageInput: true, supportsImageOutput: true },
  { id: 'black-forest-labs/flux.2-pro', label: 'FLUX.2 Pro', feature: ['text_to_image'], price: '$0.03 / img', supportsImageOutput: true },
  { id: 'google/gemini-3-flash-preview', label: 'Gemini 3 Flash', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.10 / 1M tok', isDefault: true, supportsStreaming: true },
  { id: 'openai/gpt-5-mini', label: 'GPT-5 Mini', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.15 / 1M tok', supportsStreaming: true },
  { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$3.00 / 1M tok', supportsStreaming: true },
];

const OPENAI_MODELS: ModelOption[] = [
  { id: 'gpt-image-1', label: 'GPT Image 1', feature: ['text_to_image', 'image_edit', 'image_to_image'], price: '$0.04 / img', isDefault: true, supportsImageInput: true, supportsImageOutput: true },
  { id: 'dall-e-3', label: 'DALL·E 3', feature: ['text_to_image'], price: '$0.04 / img', supportsImageOutput: true },
  { id: 'dall-e-2', label: 'DALL·E 2', feature: ['text_to_image', 'image_edit', 'image_to_image'], price: '$0.02 / img', supportsImageInput: true, supportsImageOutput: true },
  { id: 'gpt-4o', label: 'GPT-4o', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$2.50 / 1M tok', isDefault: true, supportsStreaming: true, supportsImageInput: true },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.15 / 1M tok', supportsStreaming: true },
];

const GEMINI_MODELS: ModelOption[] = [
  { id: 'gemini-2.5-flash-image', label: 'Gemini 2.5 Flash Image', feature: ['text_to_image', 'image_to_image', 'image_edit'], price: '$0.039 / img', isDefault: true, supportsImageInput: true, supportsImageOutput: true },
  { id: 'gemini-3-pro-image-preview', label: 'Gemini 3 Pro Image', feature: ['text_to_image', 'image_edit', 'image_to_image'], price: '$0.06 / img', supportsImageInput: true, supportsImageOutput: true },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash', feature: ['chat', 'prompt_enhance', 'inspire'], price: 'Free tier / $0.10 1M', isDefault: true, supportsStreaming: true },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$1.25 / 1M tok', supportsStreaming: true },
];

const HUGGINGFACE_MODELS: ModelOption[] = [
  { id: 'stabilityai/stable-diffusion-xl-base-1.0', label: 'SDXL Base 1.0', feature: ['text_to_image'], price: 'Free / HF Compute', isDefault: true, supportsImageOutput: true },
  { id: 'black-forest-labs/FLUX.1-schnell', label: 'FLUX.1 Schnell', feature: ['text_to_image'], price: 'Free / HF Compute', supportsImageOutput: true },
  { id: 'custom', label: 'Custom Endpoint', feature: ['text_to_image', 'image_to_image', 'image_edit'], price: 'Custom' },
];

const GROK_MODELS: ModelOption[] = [
  { id: 'grok-2-image-1212', label: 'Grok 2 Image', feature: ['text_to_image'], price: '$0.07 / img', isDefault: true, supportsImageOutput: true },
  { id: 'grok-2-vision-1212', label: 'Grok 2 Vision', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$2.00 / 1M tok', isDefault: true, supportsImageInput: true },
];

const QWEN_MODELS: ModelOption[] = [
  { id: 'qwen-vl-max', label: 'Qwen VL Max', feature: ['image_edit', 'image_to_image', 'text_to_image'], price: '$0.02 / req', isDefault: true, supportsImageInput: true, supportsImageOutput: true },
  { id: 'qwen2.5-72b-instruct', label: 'Qwen 2.5 72B', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.40 / 1M tok', isDefault: true },
];

const COMFYUI_MODELS: ModelOption[] = [
  { id: 'workflow_t2i', label: 'Text-to-Image Workflow', feature: ['text_to_image'], price: 'Free (Local)', isDefault: true },
  { id: 'workflow_i2i', label: 'Image-to-Image Workflow', feature: ['image_to_image', 'image_edit'], price: 'Free (Local)' },
];

const NVIDIA_MODELS: ModelOption[] = [
  { id: 'stabilityai/sdxl-turbo', label: 'SDXL Turbo (NIM)', feature: ['text_to_image'], price: 'Free credits / $0.01 img', isDefault: true, supportsImageOutput: true },
  { id: 'black-forest-labs/flux.1-dev', label: 'FLUX.1 Dev (NIM)', feature: ['text_to_image'], price: '$0.025 / img', supportsImageOutput: true },
  { id: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B (NIM)', feature: ['chat', 'prompt_enhance', 'inspire'], price: 'Free credits / $0.40 1M', isDefault: true, supportsStreaming: true },
  { id: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'Nemotron 70B', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.35 / 1M tok', supportsStreaming: true },
];

const CHEAPERINFERENCE_MODELS: ModelOption[] = [
  { id: 'flux-schnell', label: 'FLUX.1 Schnell', feature: ['text_to_image'], price: '$0.003 / img', isDefault: true, supportsImageOutput: true },
  { id: 'llama-3.3-70b', label: 'Llama 3.3 70B', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.12 / 1M tok', isDefault: true, supportsStreaming: true },
];

const ANTHROPIC_MODELS: ModelOption[] = [
  { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$3.00 / 1M tok', isDefault: true, supportsStreaming: true, supportsImageInput: true },
  { id: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.80 / 1M tok', supportsStreaming: true },
];

const MISTRAL_MODELS: ModelOption[] = [
  { id: 'mistral-large-latest', label: 'Mistral Large', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$2.00 / 1M tok', isDefault: true, supportsStreaming: true },
  { id: 'pixtral-large-latest', label: 'Pixtral Large (Vision)', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$2.00 / 1M tok', supportsImageInput: true },
  { id: 'mistral-small-latest', label: 'Mistral Small', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.20 / 1M tok', supportsStreaming: true },
];

const DEEPSEEK_MODELS: ModelOption[] = [
  { id: 'deepseek-chat', label: 'DeepSeek V3', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.27 / 1M tok', isDefault: true, supportsStreaming: true },
  { id: 'deepseek-reasoner', label: 'DeepSeek R1', feature: ['chat', 'prompt_enhance', 'inspire'], price: '$0.55 / 1M tok', supportsStreaming: true },
];

const GPT4ALL_MODELS: ModelOption[] = [
  { id: 'gpt4all-llama3', label: 'GPT4All Llama 3', feature: ['chat', 'prompt_enhance', 'inspire'], price: 'Free / Local API', isDefault: true, supportsStreaming: true },
];

const STABILITY_MODELS: ModelOption[] = [
  { id: 'stable-image-ultra', label: 'Stable Image Ultra', feature: ['text_to_image'], price: '$0.08 / img', isDefault: true, supportsImageOutput: true },
  { id: 'stable-image-core', label: 'Stable Image Core', feature: ['text_to_image'], price: '$0.03 / img', supportsImageOutput: true },
  { id: 'sd3.5-large', label: 'SD 3.5 Large', feature: ['text_to_image', 'image_to_image', 'image_edit'], price: '$0.065 / img', supportsImageInput: true, supportsImageOutput: true },
];

const SUNO_MODELS: ModelOption[] = [
  { id: 'suno-v4', label: 'Suno v4', feature: ['chat', 'inspire'], price: '$0.05 / gen', isDefault: true },
];

const OLLAMA_MODELS: ModelOption[] = [
  { id: 'llama3.2-vision', label: 'Llama 3.2 Vision', feature: ['chat', 'prompt_enhance', 'inspire'], price: 'Free / Ollama Cloud', isDefault: true, supportsImageInput: true },
  { id: 'llava', label: 'LLaVA', feature: ['chat', 'prompt_enhance', 'inspire'], price: 'Free / Ollama Cloud', supportsImageInput: true },
];

// ─── Registry ─────────────────────────────────────────────────────────
export const providerRegistry: Record<AIProvider, Partial<ProviderConfig>> = {
  openrouter: {
    provider: 'openrouter',
    label: 'OpenRouter',
    capabilities: {
      chat: true, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: true, inspire: true, customEndpoint: false,
    },
    endpoints: { baseUrl: 'https://openrouter.ai/api/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 50000, retryCount: 1 },
    models: OPENROUTER_MODELS,
  },
  openai: {
    provider: 'openai',
    label: 'OpenAI',
    capabilities: {
      chat: true, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://api.openai.com/v1', chatPath: '/chat/completions', textToImagePath: '/images/generations', imageEditPath: '/images/edits', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: OPENAI_MODELS,
  },
  gemini: {
    provider: 'gemini',
    label: 'Gemini',
    capabilities: {
      chat: true, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://generativelanguage.googleapis.com', chatPath: '/v1beta/models', timeoutMs: 45000, retryCount: 1 },
    models: GEMINI_MODELS,
  },
  huggingface: {
    provider: 'huggingface',
    label: 'Hugging Face',
    capabilities: {
      chat: false, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: false, inspire: false,
      customEndpoint: true, gradioSpace: true,
    },
    endpoints: { baseUrl: 'https://api.huggingface.co/v1', timeoutMs: 60000, retryCount: 1 },
    models: HUGGINGFACE_MODELS,
  },
  grok: {
    provider: 'grok',
    label: 'Grok',
    capabilities: {
      chat: true, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://api.x.ai/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: GROK_MODELS,
  },
  qwen: {
    provider: 'qwen',
    label: 'Qwen',
    capabilities: {
      chat: true, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://dashscope.aliyuncs.com/api/v1', chatPath: '/services/aigc/text-generation/generation', timeoutMs: 45000, retryCount: 1 },
    models: QWEN_MODELS,
  },
  comfyui: {
    provider: 'comfyui',
    label: 'ComfyUI',
    capabilities: {
      chat: false, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: false, inspire: false,
      customEndpoint: true, selfHosted: true,
    },
    endpoints: {
      baseUrl: '', textToImagePath: '/prompt', imageEditPath: '/prompt',
      imageToImagePath: '/prompt', healthPath: '/system_stats',
      timeoutMs: 120000, retryCount: 0,
    },
    models: COMFYUI_MODELS,
  },
  nvidia: {
    provider: 'nvidia',
    label: 'NVIDIA NIM',
    capabilities: {
      chat: true, text_to_image: true, image_to_image: false,
      image_edit: false, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://integrate.api.nvidia.com/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: NVIDIA_MODELS,
  },
  cheaperinference: {
    provider: 'cheaperinference',
    label: 'CheaperInference',
    capabilities: {
      chat: true, text_to_image: true, image_to_image: false,
      image_edit: false, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://api.cheaperinference.com/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: CHEAPERINFERENCE_MODELS,
  },
  anthropic: {
    provider: 'anthropic',
    label: 'Anthropic (Claude)',
    capabilities: {
      chat: true, text_to_image: false, image_to_image: false,
      image_edit: false, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://api.anthropic.com/v1', chatPath: '/messages', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: ANTHROPIC_MODELS,
  },
  mistral: {
    provider: 'mistral',
    label: 'Mistral AI',
    capabilities: {
      chat: true, text_to_image: false, image_to_image: false,
      image_edit: false, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://api.mistral.ai/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: MISTRAL_MODELS,
  },
  deepseek: {
    provider: 'deepseek',
    label: 'DeepSeek',
    capabilities: {
      chat: true, text_to_image: false, image_to_image: false,
      image_edit: false, prompt_enhance: true, inspire: true,
    },
    endpoints: { baseUrl: 'https://api.deepseek.com/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: DEEPSEEK_MODELS,
  },
  gpt4all: {
    provider: 'gpt4all',
    label: 'GPT4All',
    capabilities: {
      chat: true, text_to_image: false, image_to_image: false,
      image_edit: false, prompt_enhance: true, inspire: true, customEndpoint: true,
    },
    endpoints: { baseUrl: 'https://api.gpt4all.ai/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: GPT4ALL_MODELS,
  },
  stability: {
    provider: 'stability',
    label: 'Stability AI',
    capabilities: {
      chat: false, text_to_image: true, image_to_image: true,
      image_edit: true, prompt_enhance: false, inspire: false,
    },
    endpoints: { baseUrl: 'https://api.stability.ai/v1', modelsPath: '/engines/list', timeoutMs: 60000, retryCount: 1 },
    models: STABILITY_MODELS,
  },
  suno: {
    provider: 'suno',
    label: 'Suno',
    capabilities: {
      chat: true, text_to_image: false, image_to_image: false,
      image_edit: false, prompt_enhance: false, inspire: true,
    },
    endpoints: { baseUrl: 'https://api.suno.com/v1', timeoutMs: 45000, retryCount: 1 },
    models: SUNO_MODELS,
  },
  ollama: {
    provider: 'ollama',
    label: 'Ollama API',
    capabilities: {
      chat: true, text_to_image: false, image_to_image: false,
      image_edit: false, prompt_enhance: true, inspire: true, customEndpoint: true,
    },
    endpoints: { baseUrl: 'https://api.ollama.com/v1', chatPath: '/chat/completions', modelsPath: '/models', timeoutMs: 45000, retryCount: 1 },
    models: OLLAMA_MODELS,
  },
};

export const ALL_PROVIDER_IDS: AIProvider[] = [
  'openrouter',
  'openai',
  'gemini',
  'anthropic',
  'nvidia',
  'cheaperinference',
  'mistral',
  'deepseek',
  'stability',
  'huggingface',
  'grok',
  'qwen',
  'gpt4all',
  'suno',
  'ollama',
  'comfyui',
];

export const PROVIDER_DESCRIPTIONS: Record<AIProvider, string> = {
  openrouter: 'Unified API gateway to 100+ models. Best for multi-model routing and fallback.',
  openai: 'Industry standard for image generation (GPT Image / DALL·E) and GPT-based chat and prompts.',
  gemini: 'Google\'s default chat and image generation provider. Powers Avni AI assistant.',
  huggingface: 'Inference API & Gradio Spaces for open-source models like SDXL and FLUX.',
  grok: 'X AI\'s Grok models for vision, chat, and image generation.',
  qwen: 'Alibaba\'s Qwen models — strong image edit fallback in the default editing chain.',
  comfyui: 'Self-hosted ComfyUI workflows for fully custom T2I/I2I pipelines.',
  nvidia: 'NVIDIA NIM API for high-speed SDXL, FLUX, Llama, and Nemotron inference.',
  cheaperinference: 'Cost-optimized inference gateway for FLUX and Llama models.',
  anthropic: 'Anthropic Claude models for superior prompt engineering, vision, and chat.',
  mistral: 'Mistral AI & Pixtral models for fast European LLM and vision inference.',
  deepseek: 'DeepSeek V3 & R1 ultra-low-cost reasoning and prompt enhancement.',
  gpt4all: 'GPT4All API for lightweight open-source chat and prompt workflows.',
  stability: 'Stability AI official API for Stable Image Ultra, Core, and SD 3.5.',
  suno: 'Suno API for creative audio/music inspiration workflows.',
  ollama: 'Ollama Cloud/OpenAI-compatible v1 endpoint for Llama and LLaVA models.',
};

export const PROVIDER_ICONS: Record<AIProvider, string> = {
  openrouter: '🔀',
  openai: '✦',
  gemini: '◆',
  huggingface: '🤗',
  grok: '𝕏',
  qwen: '⚡',
  comfyui: '🖥',
  nvidia: '🟢',
  cheaperinference: '💸',
  anthropic: '🧠',
  mistral: '🌬',
  deepseek: '🐋',
  gpt4all: '🧩',
  stability: '🎨',
  suno: '🎵',
  ollama: '🦙',
};

export const CAPABILITY_LABELS: Record<keyof ProviderCapabilities, string> = {
  chat: 'Chat / Assistant',
  text_to_image: 'Text → Image',
  image_to_image: 'Image → Image',
  image_edit: 'Image Editing',
  prompt_enhance: 'Prompt Enhance',
  inspire: 'Inspire Prompts',
  customEndpoint: 'Custom Endpoint',
  selfHosted: 'Self-Hosted',
  gradioSpace: 'Gradio Space',
};

export const FEATURE_LABELS: Record<AIFeature, string> = {
  chat: 'Chat / Assistant',
  text_to_image: 'Text → Image',
  image_to_image: 'Image → Image',
  image_edit: 'Image Editing',
  prompt_enhance: 'Prompt Enhancement',
  inspire: 'Inspire Prompts',
};
