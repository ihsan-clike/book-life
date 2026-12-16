import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const TAG_POOL = [
  "Merak", "Endişe", "Motivasyon", "Keşif", "Çelişki", "Hayal", "Hedef", "Anı",
  "Farkındalık", "Moral Bozukluğu", "Öfke", "Umut", "Karar", "Soru", "Şüphe",
  "İlham", "Pişmanlık", "Gurur", "Korku", "Heyecan", "Plan", "Gözlem", "Eleştiri",
  "Kabul", "Direnç", "Özlem", "Şükran", "Analiz", "Vizyon", "Sakinlik", "Karmaşa",
];

function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA?.length || !vecB?.length || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    magA += vecA[i] * vecA[i];
    magB += vecB[i] * vecB[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

function tokenizeTurkish(text: string): Set<string> {
  const cleaned = (text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return new Set(cleaned);
}

function lexicalSimilarity(textA: string, textB: string): number {
  const a = tokenizeTurkish(textA);
  const b = tokenizeTurkish(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  a.forEach((token) => {
    if (b.has(token)) intersection++;
  });
  return intersection / Math.sqrt(a.size * b.size);
}

async function generateEmbedding(text: string): Promise<number[] | null> {
  if (!process.env.GEMINI_API_KEY) return null;
  try {
    const result = await ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: [text],
    });
    return result.embeddings?.[0]?.values ?? null;
  } catch (err) {
    console.warn("Embedding failed, continuing with lexical fallback:", err);
    return null;
  }
}

async function generateJson<T>(prompt: string, schema: Record<string, any>, systemInstruction?: string): Promise<T> {
  const interaction = await ai.interactions.create({
    model: "gemini-4-hydrogen",
    input: prompt,
    ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
    store: false,
  });

  const raw = interaction.output_text?.trim() || "{}";
  try {
    return JSON.parse(raw) as T;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    return (match ? JSON.parse(match[0]) : {}) as T;
  }
}

function rankRelevantThoughts(query: string, queryEmbedding: number[] | null, allThoughts: any[], maxCount = 5) {
  if (!Array.isArray(allThoughts) || allThoughts.length === 0) return [];

  const scored = allThoughts.map((t: any) => {
    let score = 0;
    if (queryEmbedding && Array.isArray(t.embedding)) {
      score = cosineSimilarity(queryEmbedding, t.embedding);
    } else {
      const combined = `${t.title || ""} ${(t.tags || []).join(" ")} ${t.type || ""} ${t.content || ""}`;
      score = lexicalSimilarity(query, combined);
    }
    return { ...t, score };
  });

  const threshold = queryEmbedding ? 0.42 : 0.08;
  return scored
    .filter((t) => t.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCount);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "2mb" }));

  // 1. Process Thought (Title, Dynamic Tag, Embedding)
  app.post("/api/ai/process-thought", async (req, res) => {
    try {
      const { content } = req.body;
      if (!content || typeof content !== "string") {
        return res.status(400).json({ error: "Düşünce içeriği gerekli." });
      }

      const [embedding, aiData] = await Promise.all([
        generateEmbedding(content),
        generateJson<{ title: string; type: string; tags: string[] }>(
          `Kullanıcı düşüncesi:\n"${content}"\n\nBu düşünce için kısa bir başlık (en fazla 5 kelime), tek bir ana duygu/kavram etiketi ("type") ve 3-5 destekleyici Türkçe etiket ("tags") üret.\n\nAna etiket ("type") için şu havuzdan en uygununu seç veya buna eşdeğer özgün bir Türkçe tek/iki kelimelik kavram üret: ${TAG_POOL.join(", ")}. Asla "idea", "learning", "link", "reflection", "Öğrenme", "Yansıma", "Fikir" kullanma.`,
          {
            type: "object",
            properties: {
              title: { type: "string" },
              type: { type: "string" },
              tags: { type: "array", items: { type: "string" } },
            },
            required: ["title", "type", "tags"],
          },
          "Sen empati yeteneği yüksek bir kişisel bilgi düzenleyicisisin. Tüm çıktıları Türkçe üret."
        ),
      ]);

      res.json({
        title: aiData.title || "Yeni Düşünce",
        type: aiData.type || "Farkındalık",
        tags: Array.isArray(aiData.tags) ? aiData.tags : [],
        embedding,
      });
    } catch (error) {
      console.error("process-thought error:", error);
      res.status(500).json({ error: "Düşünce işlenirken yapay zeka yanıt veremedi." });
    }
  });

  // 2. Deep Explore (Barnum / Forer Effect Insights, Ordered Uses, Warm Risks)
  app.post("/api/ai/explore-thought", async (req, res) => {
    try {
      const { content, title } = req.body;

      const aiResponse = await generateJson<{
        isExaggerated: boolean;
        insights: string;
        possibleUses: string;
        risks: string;
      }>(
        `Başlık: "${title}"\nİçerik: "${content}"\n\nKurallar:\n- "isExaggerated": Düşünce gerçeklikten kopuk derecede abartılı, felaketleştirici veya aşırı dramatikse true; makul ve gerçekçiyse false.\n- "insights": Barnum/Forer etkisi ve derin empati ile yazılmış, kişiye tam kendisi için yazılmış hissi veren ama evrensel doğrulara dokunan içgörü. Paragraflar halinde yaz, bol duygu yüklü kelimeler ve emojiler kullan. Asla madde imi (-, *, •) veya X işareti kullanma.\n- "possibleUses": Aynı sıcak, emojili ve Barnum etkili tonda 3 adımlı pratik uygulama yolu. Sıralama kesinlikle önce en kolay (🌱), sonra orta (🌿), sonra daha cesur/zor adım (🌳) şeklinde olsun.\n- "risks": Aynı şefkatli, emojili ve samimi dost tonunda görünmez kör noktalar ve nazik uyarılar. Düz paragraf şeklinde yaz.`,
        {
          type: "object",
          properties: {
            isExaggerated: { type: "boolean" },
            insights: { type: "string" },
            possibleUses: { type: "string" },
            risks: { type: "string" },
          },
          required: ["isExaggerated", "insights", "possibleUses", "risks"],
        },
        "Sen empati yeteneği çok yüksek, bilge ve şefkatli bir sırdaşsın. Soğuk klinik dil veya madde imi asla kullanmazsın. Sadece Türkçe konuş."
      );

      res.json(aiResponse);
    } catch (error) {
      console.error("explore-thought error:", error);
      res.status(500).json({ error: "Derin içgörü oluşturulamadı." });
    }
  });

  // 3. Cognitive Assistant (Warm friend with full thoughts & notebooks catalog)
  app.post("/api/ai/chat", async (req, res) => {
    try {
      const { content, history = [], thoughtContext = "", allThoughts = [], allNotebooks = [] } = req.body;

      const queryEmbedding = await generateEmbedding(content);
      const scoredThoughts = rankRelevantThoughts(content, queryEmbedding, allThoughts, 5);

      const thoughtCatalog = (allThoughts || []).map((t: any) => ({
        id: t.id,
        title: t.title || "Başlıksız",
        type: t.type || "",
        tags: t.tags || [],
        links: t.links || [],
        excerpt: (t.content || "").slice(0, 260),
      }));

      const notebookCatalog = (allNotebooks || []).map((n: any) => ({
        id: n.id,
        title: n.title || "Başlıksız Defter",
        description: n.description || "",
        tags: n.tags || [],
        stickyNote: n.stickyNote || "",
      }));

      const semanticContext = scoredThoughts
        .map((t: any) => `[ID: ${t.id} | Başlık: ${t.title} | Etiket: ${t.type}]: ${t.content}`)
        .join("\n---\n");

      const conversationText = (history || [])
        .slice(-8)
        .map((h: any) => `${h.role === "user" ? "Kullanıcı" : "Asistan"}: ${h.content}`)
        .join("\n");

      const prompt = `
AKTİF DÜŞÜNCE:
"${thoughtContext}"

ANLAMSAL OLARAK EŞLEŞEN NOTLAR:
${semanticContext || "Doğrudan anlamsal eşleşme yok, kataloğa bak."}

KULLANICININ TÜM NOTLARI VE BAĞLANTILARI:
${JSON.stringify(thoughtCatalog)}

KULLANICININ DEFTERLERİ:
${JSON.stringify(notebookCatalog)}

${conversationText ? `SOHBET GEÇMİŞİ:\n${conversationText}\n` : ""}
KULLANICININ YENİ MESAJI:
"${content}"

GÖREV:
1. En yakın arkadaşı gibi sıcak, samimi, destekleyici ve emojili bir dille Türkçe cevap ver. Asla robotik veya resmi olma.
2. Kullanıcı "sinirlendiğim şeyler", "bugün ne okudum / öğrendim", "hangi notlarım..." gibi sorular sorarsa tüm not kataloğundaki başlıkları, etiketleri ve özetleri tara; ilgili notları bularak özetle ve "Buna benzer şunu yazmışsın..." şeklinde doğal bağlar kur.
3. Cevabında gerçekten okuduğun ve yararlandığın notların ID'lerini "relatedIds" dizisine ekle (en fazla 5 ID). Eğer hiçbir nota atıf yapmadıysan boş dizi [] döndür.`;

      const aiResponse = await generateJson<{ text: string; relatedIds: string[] }>(
        prompt,
        {
          type: "object",
          properties: {
            text: { type: "string" },
            relatedIds: { type: "array", items: { type: "string" } },
          },
          required: ["text", "relatedIds"],
        },
        "Sen kullanıcının samimi, empatik ve hafızası güçlü düşünce arkadaşısın. Sadece kullanıcının kendi notlarına ve defterlerine dayanarak konuş, uydurma yapma. Sadece Türkçe yaz."
      );

      const validIds = new Set((allThoughts || []).map((t: any) => t.id));
      const mergedRelated = Array.from(
        new Set([
          ...(Array.isArray(aiResponse.relatedIds) ? aiResponse.relatedIds : []),
          ...scoredThoughts.map((t: any) => t.id),
        ])
      ).filter((id) => validIds.has(id)).slice(0, 5);

      res.json({
        text: aiResponse.text || "Düşüncelerini inceledim dostum, biraz daha açmak ister misin? 🌱",
        relevantIds: mergedRelated,
      });
    } catch (error) {
      console.error("chat error:", error);
      res.status(500).json({ error: "Asistan şu an yanıt veremedi." });
    }
  });

  // 4. Similarity Check (Auto-linking only if genuinely related)
  app.post("/api/ai/check-similarity", async (req, res) => {
    try {
      const { embedding, content = "", others = [] } = req.body;
      const connections: string[] = [];

      if (Array.isArray(embedding) && embedding.length > 0) {
        others.forEach((other: any) => {
          if (other.embedding && other.id) {
            const sim = cosineSimilarity(embedding, other.embedding);
            if (sim > 0.72) {
              connections.push(other.id);
            }
          }
        });
      } else if (content && Array.isArray(others) && others.length > 0) {
        // Fallback: ask Gemini to pick truly related notes only
        const candidates = others.slice(0, 30).map((o: any) => ({
          id: o.id,
          title: o.title || "",
          type: o.type || "",
          excerpt: (o.content || "").slice(0, 160),
        }));
        const result = await generateJson<{ relatedIds: string[] }>(
          `Yeni düşünce: "${content}"\n\nMevcut düşünceler:\n${JSON.stringify(candidates)}\n\nSadece gerçekten anlamlı ve güçlü bir tematik/duygusal bağı olan düşüncelerin ID'lerini seç. Alakasızsa boş dizi [] döndür.`,
          {
            type: "object",
            properties: {
              relatedIds: { type: "array", items: { type: "string" } },
            },
            required: ["relatedIds"],
          }
        );
        if (Array.isArray(result.relatedIds)) {
          connections.push(...result.relatedIds.filter((id) => others.some((o: any) => o.id === id)));
        }
      }

      res.json({ connections: Array.from(new Set(connections)) });
    } catch (err) {
      console.error("check-similarity error:", err);
      res.json({ connections: [] });
    }
  });

  // 5. Semantic Query System (HomeFeed "Hatırla")
  app.post("/api/ai/query", async (req, res) => {
    try {
      const { query, allThoughts = [] } = req.body;
      const queryEmbedding = await generateEmbedding(query);
      const scoredThoughts = rankRelevantThoughts(query, queryEmbedding, allThoughts, 5);

      const fallbackPool = scoredThoughts.length > 0 ? scoredThoughts : allThoughts.slice(0, 8);
      const relevantContext = fallbackPool
        .map((t: any) => `[ID: ${t.id} | ${t.title} | ${t.type}]: ${t.content}`)
        .join("\n---\n");

      if (!relevantContext) {
        return res.json({
          text: "Zihninde henüz bu konuyla ilgili bir not bulunmuyor. İlk düşünceni ekleyerek hafızanı örmeye başlayabilirsin.",
          relevantIds: [],
        });
      }

      const aiResponse = await generateJson<{ text: string; relevantIds: string[] }>(
        `Kullanıcının aradığı: "${query}"\n\nZihnindeki notlar:\n${relevantContext}\n\nSadece kullanıcının kendi notlarına dayanarak sıcak ve net bir özet yaz; hangi düşüncelerin neden birbiriyle bağ kurduğunu açıkla ve gerçekten ilgili notların ID'lerini "relevantIds" içinde döndür. İlgili not yoksa empty [] döndür.`,
        {
          type: "object",
          properties: {
            text: { type: "string" },
            relevantIds: { type: "array", items: { type: "string" } },
          },
          required: ["text", "relevantIds"],
        },
        "Sen kullanıcının kişisel hafıza asistanısın. Sadece Türkçe konuş ve sadece kullanıcının kendi notlarından çıkarım yap."
      );

      const validIds = new Set(allThoughts.map((t: any) => t.id));
      const relevantIds = (aiResponse.relevantIds || []).filter((id) => validIds.has(id));

      res.json({
        text: aiResponse.text,
        relevantIds: relevantIds.length > 0 ? relevantIds : scoredThoughts.map((t: any) => t.id),
      });
    } catch (error) {
      console.error("query error:", error);
      res.status(500).json({ error: "Sorgu işlenemedi." });
    }
  });

  // 6. Devil's Advocate
  app.post("/api/ai/devils-advocate", async (req, res) => {
    try {
      const { content, title } = req.body;
      const data = await generateJson<{ text: string }>(
        `Düşünce Başlığı: "${title}"\nDüşünce: "${content}"\n\nBu düşünceye karşı taze, sorgulayıcı ama sıcak ve destekleyici bir "Şeytanın Avukatı" bakış açısı yaz. "Bu düşüncenin harika ama gözden kaçan / zayıf noktası şu olabilir dostum..." gibi samimi ve emojili bir yaklaşımla paragraf halinde yaz.`,
        {
          type: "object",
          properties: { text: { type: "string" } },
          required: ["text"],
        },
        "Sen empatik, arkadaş canlısı ama keskin düşünen bir zihinsel yoldaşsın. Sadece Türkçe yaz."
      );
      res.json(data);
    } catch (error) {
      console.error("devils-advocate error:", error);
      res.status(500).json({ error: "Şeytanın avukatı yanıt veremedi." });
    }
  });

  // 7. Memory Links
  app.post("/api/ai/memory-links", async (req, res) => {
    try {
      const { content, title, thoughtId, allThoughts = [] } = req.body;
      const candidates = allThoughts.filter((t: any) => t.id !== thoughtId && t.title !== title);

      if (candidates.length === 0) {
        return res.json({
          text: "Zihninde karşılaştırabileceğim başka bir not henüz yok dostum. Yeni düşünceler ekledikçe aralarındaki gizli köprüleri kuracağım! 🌱",
          relevantIds: [],
        });
      }

      const queryEmbedding = await generateEmbedding(`${title}\n${content}`);
      let scoredThoughts = rankRelevantThoughts(`${title} ${content}`, queryEmbedding, candidates, 3);
      if (scoredThoughts.length === 0) {
        scoredThoughts = candidates.slice(0, 6);
      }

      const relevantContext = scoredThoughts
        .map((t: any) => `[ID: ${t.id} | ${t.title} | ${t.type}]: ${(t.content || "").slice(0, 260)}`)
        .join("\n---\n");

      const data = await generateJson<{ text: string; relevantIds: string[] }>(
        `Aktif düşünce: "${title}" - "${content}"\n\nDiğer notlar:\n${relevantContext}\n\nAktif düşünceyle gerçekten bağlantılı olan notları seç. Sıcak, samimi, emojili 1-2 paragraf yorum yaz ("Şu notlarınla bağlantılı olabilir dostum..." gibi) ve gerçekten bağlantılı ID'leri "relevantIds" içine ekle. Hiçbiri bağlantılı değilse relevantIds boş [] olsun ve yeni bir tohum olduğunu söyle.`,
        {
          type: "object",
          properties: {
            text: { type: "string" },
            relevantIds: { type: "array", items: { type: "string" } },
          },
          required: ["text", "relevantIds"],
        },
        "Sen şefkatli ve zeki bir zihinsel asistansın. Sadece Türkçe yaz."
      );

      const validIds = new Set(candidates.map((t: any) => t.id));
      res.json({
        text: data.text,
        relevantIds: (data.relevantIds || []).filter((id) => validIds.has(id)),
      });
    } catch (err) {
      console.error("memory-links error:", err);
      res.status(500).json({ error: "Hafıza bağlantıları kurulamadı." });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Cognitive Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
