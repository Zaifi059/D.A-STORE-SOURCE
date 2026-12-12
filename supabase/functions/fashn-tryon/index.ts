import { createClient } from "npm:@supabase/supabase-js@2";

const HF_SPACE = "https://fashn-ai-fashn-vton-1-5.hf.space";
const CATEGORIES = ["tops", "bottoms", "one-pieces", "auto"] as const;
type Category = (typeof CATEGORIES)[number];

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Only accept images hosted in this Supabase project's Storage.
function isProjectStorageUrl(value: unknown, supabaseUrl: string): value is string {
  if (typeof value !== "string") return false;
  try {
    const imageUrl = new URL(value);
    return imageUrl.protocol === "https:" &&
      imageUrl.hostname === new URL(supabaseUrl).hostname &&
      imageUrl.pathname.startsWith("/storage/v1/");
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) {
    console.error("Supabase function environment is incomplete");
    return json({ error: "Try-on service is temporarily unavailable." }, 500);
  }

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in to use Virtual Try-On." }, 401);

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return json({ error: "Your session expired. Sign in and try again." }, 401);

  let payload: {
    model_image?: unknown;
    garment_image?: unknown;
    category?: unknown;
    garment_photo_type?: unknown;
  };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const { model_image, garment_image } = payload;
  const category = (payload.category ?? "auto") as Category;
  const garmentPhotoType = payload.garment_photo_type === "model" ? "model" : "flat-lay";
  if (!CATEGORIES.includes(category)) {
    return json({ error: `Category must be one of: ${CATEGORIES.join(", ")}.` }, 400);
  }
  if (!isProjectStorageUrl(model_image, supabaseUrl) || !isProjectStorageUrl(garment_image, supabaseUrl)) {
    return json({ error: "Person and product photos must come from this store's image storage." }, 400);
  }

  // The upstream Space exposes a public Gradio endpoint and its own ZeroGPU quota.
  // No paid fal.ai API key or Hugging Face token is needed for the shared free quota.
  try {
    const hfResponse = await fetch(`${HF_SPACE}/gradio_api/run/try_on`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: [
          { url: model_image, path: model_image, orig_name: "person-photo", meta: { _type: "gradio.FileData" } },
          { url: garment_image, path: garment_image, orig_name: "product-photo", meta: { _type: "gradio.FileData" } },
          category === "auto" ? "tops" : category,
          garmentPhotoType,
          30,
          1.5,
          Math.floor(Math.random() * 2_000_000_000),
          true,
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });

    const responseText = await hfResponse.text();
    if (!hfResponse.ok) {
      // Do not log upstream response bodies: Gradio validation echoes signed photo URLs.
      console.error(`Hugging Face try-on returned ${hfResponse.status} (user ${user.id})`);
      if (hfResponse.status === 429 || /queue.{0,20}(full|busy)|too many requests/i.test(responseText)) {
        return json({ error: "The free Try-On queue is busy. Please wait a minute and try again." }, 429);
      }
      if (hfResponse.status === 503 || /gpu.{0,30}(available|wake)|starting|loading/i.test(responseText)) {
        return json({ error: "The free Try-On model is starting up. Please wait a minute and try again." }, 503);
      }
      return json({ error: "The free Try-On model could not process this image. Please try again shortly." }, 502);
    }

    let result: { output?: { url?: string }; data?: { output?: { url?: string } } };
    try {
      result = JSON.parse(responseText);
    } catch {
      console.error("Hugging Face returned an invalid JSON response");
      return json({ error: "The free Try-On model returned an unreadable result. Please try again." }, 502);
    }

    const responseData = result.data as unknown;
    const firstDataOutput = Array.isArray(responseData) ? responseData[0] as { url?: string } | undefined : undefined;
    const rawImageUrl = result.output?.url ?? result.data?.output?.url ?? firstDataOutput?.url;
    if (!rawImageUrl) {
      console.error("Hugging Face response contained no output image");
      return json({ error: "The free Try-On model did not return an image. Please try again." }, 502);
    }

    const imageUrl = new URL(rawImageUrl, HF_SPACE);
    if (imageUrl.origin !== HF_SPACE) {
      console.error("Rejected unexpected try-on result host", imageUrl.origin);
      return json({ error: "The free Try-On model returned an invalid image URL." }, 502);
    }
    return json({ image_url: imageUrl.toString() });
  } catch (error) {
    console.error("Hugging Face try-on request failed:", error);
    return json({ error: "The free Try-On model timed out or is temporarily unavailable. Please try again." }, 504);
  }
});

