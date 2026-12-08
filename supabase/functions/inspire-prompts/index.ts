import { getCorsHeaders } from '../_shared/cors.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

function validateInspireResponse(data: unknown): { prompts: string[] } {
  if (!data || typeof data !== 'object') throw new Error('Invalid response');
  const choices = (data as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) throw new Error('No choices');
  const content = choices[0]?.message?.content;
  if (!content || typeof content !== 'string') throw new Error('No content');
  const jsonMatch = content.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error('No JSON array in response');
  const prompts = JSON.parse(jsonMatch[0]);
  if (!Array.isArray(prompts) || prompts.length === 0) throw new Error('Invalid prompts array');
  return { prompts };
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
    const { partialPrompt = '' } = await req.json();
    const cleanPrompt = sanitizePrompt(partialPrompt);

    const apiKey = Deno.env.get('AVNI_AI_API_KEY');
    const baseUrl = Deno.env.get('AVNI_AI_BASE_URL');

    if (!apiKey || !baseUrl) {
      throw new Error('Avni AI configuration missing');
    }

    const themes = [
      'cosmic / space / nebula',
      'fantasy / magical / mythical',
      'cyberpunk / futuristic / neon',
      'nature / landscape / organic',
      'portrait / character / human',
      'architecture / urban / minimalist',
      'underwater / oceanic / deep sea',
      'surrealist / dreamlike / abstract',
    ];

    const theme = themes[Math.floor(Math.random() * themes.length)];

    const systemPrompt = `You are a creative AI art prompt generator for an image generation studio. 
Generate exactly 4 short, vivid, highly descriptive image prompts. 
Each prompt should be 1-2 sentences, rich with visual details, mood, lighting, and style cues.
Output ONLY a JSON array of 4 strings, no other text. Example:
["A glowing forest at twilight...", "A futuristic city with...", ...]`;

    const userMessage = cleanPrompt
      ? `Generate 4 creative image generation prompts expanding on this idea: "${cleanPrompt}". 
         Mix different artistic interpretations.`
      : `Generate 4 creative image generation prompts with a "${theme}" theme. 
         Make each one unique and visually striking.`;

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
          { role: 'user', content: userMessage },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Avni AI: ${errorText}`);
    }

    const data = await response.json();
    const { prompts } = validateInspireResponse(data);

    console.log('Inspire prompts generated for user:', user.id);

    return new Response(
      JSON.stringify({ prompts, theme }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    console.error('Error in inspire-prompts function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
