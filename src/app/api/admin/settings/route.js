import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyAuthCookie } from "@/lib/auth";
import { connectToDatabase, MongoSetting, MongoTeam, MongoAward } from "@/lib/mongodb";
import { INITIAL_SETTINGS } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Pragma": "no-cache",
  "Expires": "0"
};

export async function GET(request) {
  const isAuthed = await verifyAuthCookie(request);
  if (!isAuthed) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    await connectToDatabase();
    const doc = await MongoSetting.findOne({ key: "global_settings" }).lean();
    const settings = { ...INITIAL_SETTINGS, ...(doc?.value || {}) };
    return NextResponse.json({ success: true, settings }, { headers: NO_CACHE_HEADERS });
  } catch (e) {
    console.error("[Admin Settings GET Error]:", e.message);
    return NextResponse.json({ success: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}

export async function POST(request) {
  const isAuthed = await verifyAuthCookie(request);
  if (!isAuthed) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    await connectToDatabase();
    const body = await request.json();
    const applySquadPolicyToAllTeams = Boolean(body._applySquadPolicyToAllTeams);
    const cleanBody = { ...body };
    delete cleanBody._applySquadPolicyToAllTeams;

    const existing = await MongoSetting.findOne({ key: "global_settings" }).lean();
    const merged = { ...INITIAL_SETTINGS, ...(existing?.value || {}), ...cleanBody };

    if (cleanBody.defaultTeamMaxPlayers !== undefined) {
      merged.defaultTeamMaxPlayers = Math.max(1, parseInt(cleanBody.defaultTeamMaxPlayers, 10) || 15);
    }
    if (cleanBody.dynamicTeamSize !== undefined) {
      merged.dynamicTeamSize = Boolean(cleanBody.dynamicTeamSize);
    }

    await MongoSetting.findOneAndUpdate(
      { key: "global_settings" },
      { key: "global_settings", value: merged },
      { upsert: true }
    );

    // Sync team default purse across all franchise teams only if defaultTeamPurse actually changed
    if (
      cleanBody.defaultTeamPurse !== undefined &&
      Number(cleanBody.defaultTeamPurse) !== Number(existing?.value?.defaultTeamPurse)
    ) {
      const newPurse = Number(cleanBody.defaultTeamPurse) || 10000000;
      await MongoTeam.updateMany({}, { $set: { initialPurse: newPurse } }).catch(() => {});
    }

    // Optionally reset individual team limits so every team inherits the updated global policy
    if (applySquadPolicyToAllTeams) {
      await MongoTeam.updateMany({}, { $set: { maxPlayers: null } }).catch(() => {});
    }

    // Sync awards badge if maxCapacity was updated
    if (cleanBody.maxCapacity !== undefined) {
      const newCap = Number(cleanBody.maxCapacity) || 200;
      await MongoAward.updateOne(
        { title: /\d+\s*Players/i },
        { $set: { title: `${newCap} Players` } }
      ).catch(() => {});
    }

    try {
      revalidatePath("/");
      revalidatePath("/teams");
    } catch {}

    return NextResponse.json({ success: true, settings: merged }, { headers: NO_CACHE_HEADERS });
  } catch (e) {
    console.error("[Admin Settings POST Error]:", e.message);
    return NextResponse.json({ success: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
