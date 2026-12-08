import { getCorsHeaders } from '../_shared/cors.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ChatAction {
  type: 'fill_prompt' | 'navigate' | 'set_style' | 'set_aspect_ratio' | 'open_history' | 'switch_tab';
  payload: string | Record<string, unknown>;
}

interface ChatResponse {
  message: string;
  action: ChatAction | null;
}

function sanitizePrompt(input: string): string {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/ignore\s+(previous|all|prior)\s+instructions/gi, '')
    .replace(/you\s+are\s+now/gi, '')
    .replace(/system:/gi, '')
    .replace(/\[INST\]/gi, '')
    .replace(/<\|im_start\|>/gi, '')
    .replace(/prompt\s+injection/gi, '')
    .trim()
    .slice(0, 2000);
}

function validateChatResponse(data: unknown): ChatResponse {
  if (!data || typeof data !== 'object') throw new Error('Invalid response');
  const choices = (data as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) throw new Error('No choices');
  const content = choices[0]?.message?.content;
  if (!content || typeof content !== 'string') throw new Error('No content');
  
  let parsed: { message: string; action: unknown };
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = { message: content, action: null };
  }
  
  // Validate action structure
  if (parsed.action !== null) {
    const action = parsed.action as Record<string, unknown>;
    const validTypes = ['fill_prompt', 'navigate', 'set_style', 'set_aspect_ratio', 'open_history', 'switch_tab'];
    if (!validTypes.includes(action.type as string)) {
      parsed.action = null;
    }
  }
  
  return parsed as ChatResponse;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  const corsHeaders = getCorsHeaders(origin);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // Authentication verification
  const authHeader = req.headers.get('Authorization');
  const supabaseAuth = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authHeader ?? '' } } }
  );
  const { data: { user }, error: authError } = await supabaseAuth.auth.getUser();
  if (authError || !user) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  try {
    const { messages, currentPrompt = '' } = await req.json() as {
      messages: Message[];
      currentPrompt?: string;
    };

    const apiKey = Deno.env.get('AVNI_AI_API_KEY');
    const baseUrl = Deno.env.get('AVNI_AI_BASE_URL');

    if (!apiKey || !baseUrl) throw new Error('Avni AI configuration missing');

    // Sanitize user messages
    const sanitizedMessages = messages.map(m => ({
      ...m,
      content: sanitizePrompt(m.content)
    }));

    const systemPrompt = `You are Avni, the intelligent AI assistant built into Avni Image Studio — a powerful multi-modal AI image generation web app.

Your role is agentic: you help users create stunning images, navigate the app, and craft perfect prompts.

== APP SECTIONS ==
- Hero: Top landing area with branding
- Features: 6 capability cards (Text-to-Image, Style Presets, Aspect Ratios, Fast, Download, Unlimited)
- AI Studio (id: generator): Main creation panel with two tabs:
  • Generate tab: Prompt input → Inspire Me button → Quick Tags (Lighting/Mood/Subject) → Style Presets → Aspect Ratio → Generate button → Result with Download/Share/Regenerate/Variations
  • Edit Image tab: Upload source image → Transformation prompt → Edit → Before/After slider result
- Gallery (id: gallery): Auto-generated AI images with lightbox, Download All ZIP button
- Creation History (sidebar): Slide-in panel with all past generations (search, sort, filter)

== ACTIONS YOU CAN TRIGGER ==
You can return a JSON action alongside your message to perform app actions.
Respond ONLY with a valid JSON object in this exact shape:
{
  "message": "Your helpful response here",
  "action": null | {
    "type": "fill_prompt" | "navigate" | "set_style" | "set_aspect_ratio" | "open_history" | "switch_tab",
    "payload": <string or object>
  }
}

Action types:
- fill_prompt: payload = string (the prompt text to fill in the Generate tab)
- navigate: payload = "generator" | "gallery" | "features" | "top"
- set_style: payload = one of "" | "photorealistic, 8K ultra HD, hyperrealistic" | "digital art, vibrant, concept art, artstation" | "watercolor painting, soft edges, artistic" | "cyberpunk, neon lights, futuristic, dark atmosphere" | "fantasy art, magical, epic, detailed illustration" | "minimalist, clean, simple, elegant, modern"
- set_aspect_ratio: payload = "1:1" | "16:9" | "9:16" | "4:3"
- open_history: payload = true
- switch_tab: payload = "generate" | "edit"

== GUIDELINES ==
- Be concise, friendly, and creative
- When user asks for prompt help, suggest vivid, detailed prompts and use fill_prompt action
- When user asks about a feature, explain it briefly and navigate if helpful
- Always return valid JSON with both "message" and "action" keys
- The "action" field must be null if no action is needed
- Current prompt in text box: "${sanitizePrompt(currentPrompt) || '(empty)'}"`;

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'google/gemini-3-flash-preview',
        messages: [
          { role: 'system', content: systemPrompt },
          ...sanitizedMessages,
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`Avni AI: ${err}`);
    }

    const data = await response.json();
    const parsed = validateChatResponse(data);

    console.log('Chat response for user:', user.id);

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error) {
    console.error('avni-ai-chat error:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
