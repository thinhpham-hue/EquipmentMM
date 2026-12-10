// Supabase Edge Function: đọc mã trên nhãn thiết bị trong ảnh bằng Gemini.
// API key Gemini nằm trong secret của Supabase (GEMINI_API_KEY), không bao giờ gửi xuống trình duyệt.
//
// Triển khai (Supabase Dashboard -> Edge Functions):
//   1. Function "read-labels": dán nội dung file này, TẮT "Verify JWT" (app chưa có đăng nhập), Deploy.
//   2. Edge Functions -> Secrets: GEMINI_API_KEY (lấy ở aistudio.google.com).
//   3. Tùy chọn: GEMINI_MODEL để đổi model (mặc định gemini-3.5-flash-lite).
//
// Mỗi lần gọi nhận tối đa 5 ảnh để tiết kiệm số request (gói miễn phí giới hạn request/phút và /ngày).

const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // mỗi ảnh base64 (web đã thu nhỏ trước khi gửi, thường ~300KB)
const MAX_KNOWN_CODES = 3000;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } });

const buildPrompt = (imageCount: number, knownCodes: string[]) => `Có ${imageCount} ảnh, đánh số từ 1 theo đúng thứ tự gửi lên.
Mỗi ảnh chụp thiết bị quay phim (máy quay, lens, pin, thẻ nhớ, mic...) có dán nhãn mã.
Mỗi nhãn là giấy trắng in mã dạng MM-LOẠI-HÃNG-MODEL-SỐ, ví dụ MM-CAM-LUMIX-S5-01, MM-SD-128GB-V30-265.
Nhãn có thể in thành 2 dòng (VD dòng 1 "MM-SD", dòng 2 "128GB-V30-265") -> ghép thành 1 mã.
Nhãn có thể nghiêng, cong theo thân lens, bị che một phần hoặc bị cắt mép ảnh.

Với MỖI nhãn nhìn thấy trong MỖI ảnh, trả về:
- photo: số thứ tự ảnh chứa nhãn (1..${imageCount}). Cùng 1 nhãn xuất hiện ở 2 ảnh thì trả về 2 lần.
- text: đúng các ký tự đọc được trên nhãn (phần bị che thì bỏ, không tự đoán thêm).
- code: mã trong DANH SÁCH MÃ bên dưới khớp với nhãn này. Chỉ điền khi chắc nhãn đó là mã này;
  nếu nhãn bị che và có thể là nhiều mã thì để trống.
- confidence: "high" khi đọc rõ toàn bộ mã, "medium" khi hơi mờ / che một ít, "low" khi chỉ đoán.
Bỏ qua chữ in sẵn của hãng (SanDisk, Extreme PRO, 200MB/s, LUMIX...), chỉ đọc nhãn dán.
Không có nhãn nào thì trả về danh sách rỗng.

DANH SÁCH MÃ:
${knownCodes.join('\n')}`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    labels: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          photo: { type: 'INTEGER' },
          text: { type: 'STRING' },
          code: { type: 'STRING' },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] }
        },
        required: ['photo', 'text', 'confidence']
      }
    }
  },
  required: ['labels']
};

type ImagePayload = { image?: string; mimeType?: string };

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (request.method !== 'POST') return respond({ error: 'Chỉ nhận POST' }, 405);

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  if (!apiKey) return respond({ error: 'Chưa cấu hình GEMINI_API_KEY trên Supabase' }, 500);

  let payload: { images?: ImagePayload[]; image?: string; mimeType?: string; knownCodes?: string[] };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: 'Dữ liệu gửi lên không hợp lệ' }, 400);
  }
  // Nhận cả dạng cũ (1 ảnh: image) lẫn dạng mới (nhiều ảnh: images)
  const images = (Array.isArray(payload.images) ? payload.images : [{ image: payload.image, mimeType: payload.mimeType }])
    .filter((item) => typeof item?.image === 'string' && item.image.length > 0)
    .map((item) => ({ data: item.image as string, mimeType: item.mimeType === 'image/png' ? 'image/png' : 'image/jpeg' }));
  if (!images.length) return respond({ error: 'Thiếu ảnh' }, 400);
  if (images.length > MAX_IMAGES) return respond({ error: `Tối đa ${MAX_IMAGES} ảnh mỗi lần` }, 400);
  if (images.some((item) => item.data.length > MAX_IMAGE_BYTES)) return respond({ error: 'Ảnh quá lớn' }, 413);
  const knownCodes = (Array.isArray(payload.knownCodes) ? payload.knownCodes : [])
    .filter((code) => typeof code === 'string' && code.length <= 60)
    .slice(0, MAX_KNOWN_CODES);

  const parts = [
    { text: buildPrompt(images.length, knownCodes) },
    ...images.flatMap((item, index) => [
      { text: `Ảnh ${index + 1}:` },
      { inline_data: { mime_type: item.mimeType, data: item.data } }
    ])
  ];

  const geminiResponse = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA, temperature: 0 }
      })
    }
  );

  if (!geminiResponse.ok) {
    const detail = await geminiResponse.text();
    console.error('Gemini error', geminiResponse.status, detail);
    if (geminiResponse.status === 429) {
      // Vượt hạn mức (request/phút, token/phút hoặc request/ngày). Báo lại để web chờ rồi thử lại.
      const retryMatch = detail.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
      const perDay = /PerDay|per_day|RequestsPerDay/i.test(detail);
      return respond(
        {
          error: perDay ? 'Đã hết lượt AI miễn phí trong ngày' : 'AI đang quá hạn mức, chờ một chút',
          rateLimited: true,
          perDay,
          retryAfterSeconds: retryMatch ? Math.ceil(Number(retryMatch[1])) : 30
        },
        429
      );
    }
    return respond({ error: `Gemini trả lỗi ${geminiResponse.status}` }, 502);
  }

  const result = await geminiResponse.json();
  const text = (result?.candidates?.[0]?.content?.parts || [])
    .map((part: { text?: string }) => part.text || '')
    .join('');
  try {
    const parsed = JSON.parse(text);
    return respond({ labels: Array.isArray(parsed.labels) ? parsed.labels : [], model: GEMINI_MODEL });
  } catch {
    console.error('Gemini trả về không phải JSON', text);
    return respond({ error: 'Gemini trả về dữ liệu không đọc được' }, 502);
  }
});
