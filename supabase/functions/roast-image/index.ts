import { getCorsHeaders } from '../_shared/cors.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function validateRoastResponse(data: unknown): { roastedImage: string } {
  if (!data || typeof data !== 'object') throw new Error('Invalid response');
  const choices = (data as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) throw new Error('No choices');
  const imageUrl = choices[0]?.message?.images?.[0]?.image_url?.url;
  if (!imageUrl || typeof imageUrl !== 'string') throw new Error('No roasted image');
  return { roastedImage: imageUrl };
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
    const { image } = await req.json();

    if (!image) {
      throw new Error('No image provided');
    }

    console.log('Starting roast generation for user:', user.id);

    const apiKey = Deno.env.get('AVNI_AI_API_KEY');
    const baseUrl = Deno.env.get('AVNI_AI_BASE_URL');

    if (!apiKey || !baseUrl) {
      throw new Error('Avni AI configuration missing');
    }

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-3-pro-image-preview',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: image } },
              { type: 'text', text: 'Overlay this with insane roast scribble, red ink, doodles, remarks, comments.' },
            ],
          },
        ],
        modalities: ['image', 'text'],
        image_config: { aspect_ratio: '1:1' },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Avni AI Error:', errorText);
      throw new Error(`Avni AI request failed: ${errorText}`);
    }

    const data = await response.json();
    const { roastedImage } = validateRoastResponse(data);

    console.log('Roast generation complete for user:', user.id);

    return new Response(
      JSON.stringify({ roastedImage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    console.error('Error in roast-image function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
