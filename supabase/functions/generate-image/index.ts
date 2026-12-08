import { getCorsHeaders } from '../_shared/cors.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function sanitizePrompt(input: string): string {
  if (!input || typeof input !== 'string') return '';
  // Basic sanitization for prompt injection prevention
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

function validateImageResponse(data: unknown): { imageUrl: string } {
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid response: not an object');
  }
  const choices = (data as Record<string, unknown>).choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error('Invalid response: no choices');
  }
  const message = choices[0]?.message;
  if (!message || typeof message !== 'object') {
    throw new Error('Invalid response: no message');
  }
  const images = (message as Record<string, unknown>).images;
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error('Invalid response: no images');
  }
  const imageUrl = images[0]?.image_url?.url;
  if (!imageUrl || typeof imageUrl !== 'string') {
    throw new Error('Invalid response: no image URL');
  }
  return { imageUrl };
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
    const { prompt, aspectRatio = '1:1', style = '', imageBase64 = null } = await req.json();

    if (!prompt) {
      throw new Error('No prompt provided');
    }

    // Sanitize user input
    const cleanPrompt = sanitizePrompt(prompt);
    const cleanStyle = sanitizePrompt(style);
    if (!cleanPrompt) {
      throw new Error('Prompt is empty after sanitization');
    }

    const apiKey = Deno.env.get('AVNI_AI_API_KEY');
    const baseUrl = Deno.env.get('AVNI_AI_BASE_URL');

    if (!apiKey || !baseUrl) {
      throw new Error('Avni AI configuration missing');
    }

    const fullPrompt = cleanStyle ? `${cleanPrompt}, ${cleanStyle}` : cleanPrompt;
    const isEditMode = Boolean(imageBase64);

    console.log(`Mode: ${isEditMode ? 'edit' : 'generate'}, user: ${user.id}, prompt: ${cleanPrompt.slice(0, 80)}`);

    // Build message content
    const contentParts: object[] = [];

    if (isEditMode && imageBase64) {
      contentParts.push({
        type: 'image_url',
        image_url: { url: imageBase64 },
      });
    }

    contentParts.push({
      type: 'text',
      text: isEditMode
        ? `Edit this image: ${fullPrompt}. Apply the transformation while preserving the overall composition.`
        : `Create a stunning, high-quality image: ${fullPrompt}. Make it visually impressive and artistic.`,
    });

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash-image',
        messages: [{ role: 'user', content: contentParts }],
        modalities: ['image', 'text'],
        image_config: { aspect_ratio: aspectRatio, image_size: '1K' },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Avni AI Error:', errorText);
      throw new Error(`Avni AI: ${errorText}`);
    }

    const data = await response.json();
    const { imageUrl } = validateImageResponse(data);

    // Store in Supabase Storage using user's auth (not service role)
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader ?? '' } } }
    );

    const base64Data = imageUrl.replace(/^data:image\/\w+;base64,/, '');
    const binaryData = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
    const blob = new Blob([binaryData], { type: 'image/png' });

    const folder = isEditMode ? 'edits' : 'gallery';
    const fileName = `${folder}/${user.id}/${crypto.randomUUID()}.png`;

    const { error: uploadError } = await supabase.storage
      .from('generated-images')
      .upload(fileName, blob, {
        contentType: 'image/png',
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
      return new Response(
        JSON.stringify({ imageUrl, prompt: cleanPrompt }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    const { data: { publicUrl } } = supabase.storage
      .from('generated-images')
      .getPublicUrl(fileName);

    console.log('Image stored:', publicUrl);

    return new Response(
      JSON.stringify({ imageUrl: publicUrl, prompt: cleanPrompt }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (error) {
    console.error('Error in generate-image function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
