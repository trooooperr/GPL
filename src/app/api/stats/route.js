import { NextResponse } from "next/server";
import { connectToDatabase, MongoRegistration, MongoTeam, MongoSetting } from "@/lib/mongodb";
import { INITIAL_SETTINGS } from "@/lib/constants";

const STATS_CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
  "CDN-Cache-Control": "public, s-maxage=60",
  "Vercel-CDN-Cache-Control": "public, s-maxage=60",
};

export async function GET() {
  try {
    await connectToDatabase();
    const [counts, totalTeamsCount, settingDoc] = await Promise.all([
      MongoRegistration.aggregate([
        { $group: { _id: "$paymentStatus", count: { $sum: 1 } } }
      ]),
      MongoTeam.countDocuments(),
      MongoSetting.findOne(
        { key: "global_settings" },
        {
          "value.bannerUrl": 0,
          "value.rulesPosterUrl": 0,
          "value.aboutPhotos": 0,
          "value.qrCodeImage": 0,
          "value.adminPassword": 0,
          "value.adminUsername": 0
        }
      ).lean(),
    ]);

    const settings = { ...INITIAL_SETTINGS, ...(settingDoc?.value || {}) };
    if (settings.aboutPhotos && Array.isArray(settings.aboutPhotos)) {
      settings.aboutPhotos = settings.aboutPhotos.map((p, idx) =>
        p.startsWith("data:") ? (idx === 0 ? "/images/gpl-card-2.jpg" : "/images/gpl-about-poster-clean.jpg") : p
      );
    }
    let total = 0;
    let approved = 0;
    let rejected = 0;
    let pending = 0;

    (counts || []).forEach((c) => {
      const cnt = c.count || 0;
      total += cnt;
      if (c._id === "Approved") approved = cnt;
      else if (c._id === "Rejected") rejected = cnt;
      else if (c._id === "Pending") pending = cnt;
    });

    const totalTeams = totalTeamsCount || 10;
    const cap = settings.maxCapacity || 200;

    // Sanitize settings to never expose admin credentials to public clients
    const safeSettings = { ...settings };
    delete safeSettings.adminPassword;
    delete safeSettings.adminUsername;

    return NextResponse.json({
      success: true,
      stats: {
        totalRegistrations: total,
        totalRegistered: total,
        approved,
        rejected,
        pending,
        available: Math.max(0, cap - approved),
        remainingSlots: Math.max(0, cap - approved),
        totalTeams,
        maxCapacity: cap,
        registrationFee: settings.registrationFee || 100,
        upiId: settings.upiId || "shahbazkhandm@okhdfcbank"
      },
      settings: safeSettings
    }, { headers: STATS_CACHE_HEADERS });
  } catch (e) {
    const safeInitial = { ...INITIAL_SETTINGS };
    delete safeInitial.adminPassword;
    delete safeInitial.adminUsername;

    return NextResponse.json({
      success: true,
      stats: {
        totalRegistrations: 0,
        totalRegistered: 0,
        approved: 0,
        rejected: 0,
        pending: 0,
        available: 200,
        remainingSlots: 200,
        totalTeams: 10,
        maxCapacity: 200,
        registrationFee: 100,
        upiId: "shahbazkhandm@okhdfcbank"
      },
      settings: safeInitial
    }, { headers: STATS_CACHE_HEADERS });
  }
}
