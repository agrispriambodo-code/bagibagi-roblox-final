function parseAmount(value) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    // Mengubah "10.000", "Rp 10.000", "10,000" menjadi 10000
    const onlyDigits = value.replace(/[^\d]/g, "");
    const number = Number(onlyDigits);

    if (!Number.isNaN(number) && number > 0) {
      return number;
    }
  }

  return 0;
}

function pickFirstValid(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value).trim();
    }
  }

  return "";
}

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({
      ok: true,
      message: "Webhook Bagibagi aktif.",
      endpoint: "/api/bagibagi",
      topic: process.env.BAGIBAGI_TOPIC || "BagibagiDonate_V1",
      defaultUsername: process.env.BAGIBAGI_TEST_USERNAME || "Belum diisi",
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      ok: false,
      error: "Method tidak diizinkan. Gunakan POST.",
    });
  }

  try {
    const ROBLOX_API_KEY = process.env.ROBLOX_API_KEY;
    const ROBLOX_UNIVERSE_ID = process.env.ROBLOX_UNIVERSE_ID;
    const TOPIC = process.env.BAGIBAGI_TOPIC || "BagibagiDonate_V1";
    const DEFAULT_USERNAME = process.env.BAGIBAGI_TEST_USERNAME || "Juicy_19";
    const DEFAULT_AMOUNT = Number(process.env.BAGIBAGI_DEFAULT_AMOUNT || 10000);

    if (!ROBLOX_API_KEY) {
      return res.status(500).json({
        ok: false,
        error: "ROBLOX_API_KEY belum diisi di Vercel Environment Variables.",
      });
    }

    if (!ROBLOX_UNIVERSE_ID) {
      return res.status(500).json({
        ok: false,
        error: "ROBLOX_UNIVERSE_ID belum diisi di Vercel Environment Variables.",
      });
    }

    const body = req.body || {};

    console.log("=== BAGIBAGI WEBHOOK MASUK ===");
    console.log(JSON.stringify(body));

    let amount = parseAmount(
      body.amount ||
      body.nominal ||
      body.total ||
      body.price ||
      body.jumlah ||
      body.value
    );

    const donorName = pickFirstValid(
      body.roblox_username,
      body.username,
      body.name,
      body.donator_name,
      body.display_name,
      body.sender,
      body.pengirim,
      body.from,
      body.user,
      DEFAULT_USERNAME
    );

    const transactionId = pickFirstValid(
      body.transaction_id,
      body.transactionId,
      body.id,
      body.txId,
      "bagibagi-test-" + Date.now()
    );

    const message = pickFirstValid(
      body.message,
      body.note,
      body.pesan,
      body.description,
      "Test Bagibagi ke Roblox"
    );

    // Kalau tombol Send Webhook Test dari Bagibagi tidak mengirim amount,
    // tetap kirim notif test ke Roblox agar bisa dicek.
    if (!amount || amount <= 0) {
      amount = DEFAULT_AMOUNT;
      console.log("Amount tidak ditemukan, memakai default:", amount);
    }

    const payload = {
      transaction_id: transactionId,
      name: donorName,
      username: donorName,
      amount: amount,
      message: message,
      mediaShareUrl: body.mediaShareUrl || body.media_share_url || "",
      created_at: body.created_at || body.createdAt || new Date().toISOString(),
      source: "bagibagi",
      raw: body,
    };

    const robloxUrl =
      "https://apis.roblox.com/cloud/v2/universes/" +
      ROBLOX_UNIVERSE_ID +
      ":publishMessage";

    console.log("Kirim ke Roblox:", {
      url: robloxUrl,
      topic: TOPIC,
      payload: payload,
    });

    const robloxResponse = await fetch(robloxUrl, {
      method: "POST",
      headers: {
        "x-api-key": ROBLOX_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topic: TOPIC,
        message: JSON.stringify(payload),
      }),
    });

    const robloxText = await robloxResponse.text();

    console.log("Roblox status:", robloxResponse.status);
    console.log("Roblox response:", robloxText);

    if (!robloxResponse.ok) {
      return res.status(500).json({
        ok: false,
        error: "Gagal publish ke Roblox Open Cloud.",
        robloxStatus: robloxResponse.status,
        robloxResponse: robloxText,
        topic: TOPIC,
        payload: payload,
      });
    }

    return res.status(200).json({
      ok: true,
      sentToRoblox: true,
      topic: TOPIC,
      payload: payload,
    });
  } catch (error) {
    console.error("Webhook error:", error);

    return res.status(500).json({
      ok: false,
      error: error.message || "Unknown error",
    });
  }
};
