import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyAuthCookie } from "@/lib/auth";
import { connectToDatabase, MongoTeam, MongoRegistration, MongoSetting } from "@/lib/mongodb";
import { INITIAL_TEAMS, INITIAL_SETTINGS, getTeamSquadLimit } from "@/lib/constants";
import { sendTeamAssignmentEmail } from "@/lib/email";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Pragma": "no-cache",
  "Expires": "0"
};

function sanitizeTeamMaxPlayers(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = parseInt(val, 10);
  if (isNaN(num)) return null;
  if (num <= 0) return 0; // Dynamic / Unlimited
  return Math.max(1, num);
}

function safeRevalidatePublic() {
  try {
    revalidatePath("/");
    revalidatePath("/teams");
  } catch {}
}

const LIGHT_SETTINGS_PROJECTION = {
  "value.bannerUrl": 0,
  "value.rulesPosterUrl": 0,
  "value.aboutPhotos": 0,
  "value.qrCodeImage": 0,
  "value.rules": 0,
  "value.adminPassword": 0,
  "value.adminUsername": 0
};

async function getPopulatedTeams() {
  const [mongoTeams, mongoRegs, settingDoc] = await Promise.all([
    MongoTeam.find().lean(),
    MongoRegistration.find({}, "id name speciality ward tshirtSize soldPrice teamId").lean(),
    MongoSetting.findOne({ key: "global_settings" }, LIGHT_SETTINGS_PROJECTION).lean()
  ]);

  let rawTeams = mongoTeams;
  
  // If no teams in DB, seed with INITIAL_TEAMS
  if (!rawTeams || rawTeams.length === 0) {
    await MongoTeam.insertMany(INITIAL_TEAMS).catch(() => {});
    rawTeams = INITIAL_TEAMS;
  }
  
  const regs = mongoRegs || [];
  const settings = { ...INITIAL_SETTINGS, ...(settingDoc?.value || {}) };
  const defaultPurse = Number(settings.defaultTeamPurse) || 10000000;

  return rawTeams.map((t) => {
    const initialPurse = typeof t.initialPurse === "number" ? t.initialPurse : defaultPurse;

    // Synchronize active roster from both t.members and r.teamId, ignoring stale deleted IDs
    const memberMap = new Map();
    (t.members || []).forEach((mid) => {
      const found = regs.find((r) => r.id === mid);
      if (found) memberMap.set(found.id, found);
    });
    regs.forEach((r) => {
      if (r.teamId === t.id) memberMap.set(r.id, r);
    });
    const teamMembers = Array.from(memberMap.values());

    const spentPurse = teamMembers.reduce((sum, m) => sum + (Number(m.soldPrice) || 0), 0);
    const remainingPurse = Math.max(0, initialPurse - spentPurse);
    const normalizedMaxPlayers =
      t.maxPlayers === 0
        ? 0
        : typeof t.maxPlayers === "number" && !isNaN(t.maxPlayers) && t.maxPlayers > 0
        ? t.maxPlayers
        : null;
    const effectiveMaxPlayers = getTeamSquadLimit({ ...t, maxPlayers: normalizedMaxPlayers }, settings);

    return {
      id: t.id,
      name: t.name,
      shortCode: t.shortCode,
      owner: t.owner,
      captain: t.captain,
      established: t.established || "2024",
      championships: t.championships || 0,
      logo: t.logo?.startsWith("data:") ? `/api/team-logo?id=${t.id}` : (t.logo || "/images/gpl-logo.png"),
      themeColor: t.themeColor || "#0041b9",
      initialPurse,
      spentPurse,
      remainingPurse,
      maxPlayers: normalizedMaxPlayers,
      effectiveMaxPlayers,
      members: teamMembers.map((m) => m.id),
      memberDetails: teamMembers.map((r) => ({
        id: r.id,
        name: r.name,
        speciality: r.speciality,
        ward: r.ward,
        tshirtSize: r.tshirtSize,
        soldPrice: Number(r.soldPrice) || 0
      }))
    };
  });
}

export async function GET(request) {
  const isAuthed = await verifyAuthCookie(request);
  if (!isAuthed) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    await connectToDatabase();
    const teams = await getPopulatedTeams();
    return NextResponse.json({ success: true, teams }, { headers: NO_CACHE_HEADERS });
  } catch (e) {
    console.error("[Admin Teams GET Error]:", e.message);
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
    const { action, teamId, teamData, playerId, playerIds, soldPrice, cardDataUrl } = body;

    // 0. BATCH ASSIGN PLAYERS TO TEAM
    if (action === "batchAssign" && Array.isArray(playerIds) && playerIds.length > 0) {
      if (teamId && teamId !== "unassign" && teamId !== "" && teamId !== "null") {
        // Exclude any rejected players
        const eligiblePlayers = await MongoRegistration.find(
          { id: { $in: playerIds }, paymentStatus: { $ne: "Rejected" } },
          "id"
        ).lean();
        const eligibleIds = eligiblePlayers.map((p) => p.id);

        if (eligibleIds.length === 0) {
          return NextResponse.json(
            { success: false, error: "Selected players are rejected or invalid and cannot be assigned to any team." },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }

        const [targetTeam, settingDoc, currentCount] = await Promise.all([
          MongoTeam.findOne({ id: teamId }).lean(),
          MongoSetting.findOne({ key: "global_settings" }, LIGHT_SETTINGS_PROJECTION).lean(),
          MongoRegistration.countDocuments({ teamId, id: { $nin: eligibleIds } })
        ]);
        const settings = { ...INITIAL_SETTINGS, ...(settingDoc?.value || {}) };
        const effectiveMax = getTeamSquadLimit(targetTeam, settings);

        if (effectiveMax !== null) {
          const availableSlots = Math.max(0, effectiveMax - currentCount);
          if (eligibleIds.length > availableSlots) {
            return NextResponse.json(
              {
                success: false,
                error: `Only ${availableSlots} slot(s) remaining in ${targetTeam?.name || "team"} (Limit: ${effectiveMax}). Increase team limit or switch to Dynamic.`
              },
              { status: 400, headers: NO_CACHE_HEADERS }
            );
          }
        }

        await MongoTeam.updateMany({}, { $pull: { members: { $in: eligibleIds } } });
        const numericSoldPrice = Math.max(0, Number(soldPrice) || 0);
        await MongoTeam.findOneAndUpdate({ id: teamId }, { $addToSet: { members: { $each: eligibleIds } } });
        await MongoRegistration.updateMany({ id: { $in: eligibleIds } }, { $set: { teamId, soldPrice: numericSoldPrice } });
      } else {
        await MongoTeam.updateMany({}, { $pull: { members: { $in: playerIds } } });
        await MongoRegistration.updateMany({ id: { $in: playerIds } }, { $set: { teamId: null, soldPrice: 0 } });
      }

      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, teams }, { headers: NO_CACHE_HEADERS });
    }

    // 1. ASSIGN / UNASSIGN PLAYER
    if (action === "assign") {
      if (playerId) {
        // If a valid teamId is provided, verify player is not rejected and check capacity before modifying DB
        if (teamId && teamId !== "unassign" && teamId !== "" && teamId !== "null") {
          const [playerDoc, targetTeam, settingDoc, activeCount] = await Promise.all([
            MongoRegistration.findOne({ id: playerId }, "paymentStatus").lean(),
            MongoTeam.findOne({ id: teamId }).lean(),
            MongoSetting.findOne({ key: "global_settings" }, LIGHT_SETTINGS_PROJECTION).lean(),
            MongoRegistration.countDocuments({ teamId, id: { $ne: playerId } })
          ]);

          if (!playerDoc) {
            return NextResponse.json(
              { success: false, error: "Player record not found." },
              { status: 404, headers: NO_CACHE_HEADERS }
            );
          }

          if (playerDoc.paymentStatus === "Rejected") {
            return NextResponse.json(
              { success: false, error: "Cannot assign a rejected player to any team." },
              { status: 400, headers: NO_CACHE_HEADERS }
            );
          }

          const settings = { ...INITIAL_SETTINGS, ...(settingDoc?.value || {}) };
          const effectiveMax = getTeamSquadLimit(targetTeam, settings);

          if (targetTeam && effectiveMax !== null && activeCount >= effectiveMax) {
            return NextResponse.json(
              {
                success: false,
                error: `Team squad is full (${activeCount}/${effectiveMax} players). Increase the team limit or set it to Dynamic.`
              },
              { status: 400, headers: NO_CACHE_HEADERS }
            );
          }

          // Safe to move from previous team to target team
          await MongoTeam.updateMany({}, { $pull: { members: playerId } });
          const numericSoldPrice = Math.max(0, Number(soldPrice) || 0);
          await MongoTeam.findOneAndUpdate({ id: teamId }, { $addToSet: { members: playerId } });
          const updateFields = { teamId, soldPrice: numericSoldPrice };
          if (cardDataUrl) {
            updateFields.cardUrl = cardDataUrl;
          }
          const updatedPlayer = await MongoRegistration.findOneAndUpdate(
            { id: playerId },
            updateFields,
            { new: true }
          ).lean();

          if (targetTeam && updatedPlayer) {
            await sendTeamAssignmentEmail(updatedPlayer, targetTeam, cardDataUrl).catch((err) => {
              console.warn("[Auction Draft Email Notice]:", err.message);
            });
          }
        } else {
          // Unassign from team
          await MongoTeam.updateMany({}, { $pull: { members: playerId } });
          await MongoRegistration.findOneAndUpdate({ id: playerId }, { teamId: null, soldPrice: 0 });
        }
      }
      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, teams }, { headers: NO_CACHE_HEADERS });
    }

    // 1.2 QUICK UPDATE TEAM SQUAD LIMIT
    if (action === "updateLimit" && teamId) {
      const maxPlayers = sanitizeTeamMaxPlayers(body.maxPlayers);
      await MongoTeam.findOneAndUpdate({ id: teamId }, { $set: { maxPlayers } });
      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, teams }, { headers: NO_CACHE_HEADERS });
    }

    // 1.3 RESET ALL TEAMS TO GLOBAL DEFAULT LIMIT
    if (action === "resetAllLimits") {
      await MongoTeam.updateMany({}, { $set: { maxPlayers: null } });
      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, teams }, { headers: NO_CACHE_HEADERS });
    }

    // 1.5 UPDATE PLAYER SOLD PRICE
    if (action === "updateSoldPrice") {
      if (playerId) {
        const numericSoldPrice = Math.max(0, Number(soldPrice) || 0);
        const updateFields = { soldPrice: numericSoldPrice };
        if (cardDataUrl) {
          updateFields.cardUrl = cardDataUrl;
        }
        await MongoRegistration.findOneAndUpdate({ id: playerId }, updateFields);
      }
      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, teams }, { headers: NO_CACHE_HEADERS });
    }

    // 2. DELETE TEAM
    if (action === "delete") {
      if (teamId) {
        await MongoTeam.findOneAndDelete({ id: teamId });
        await MongoRegistration.updateMany({ teamId }, { teamId: null });
      }
      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, teams }, { headers: NO_CACHE_HEADERS });
    }

    // 3. UPDATE TEAM
    if ((action === "update" || teamId) && teamData) {
      const cleanData = { ...teamData };
      delete cleanData._id;
      delete cleanData.effectiveMaxPlayers;
      delete cleanData.spentPurse;
      delete cleanData.remainingPurse;
      delete cleanData.memberDetails;

      if (cleanData.initialPurse !== undefined) {
        cleanData.initialPurse = Math.max(0, Number(cleanData.initialPurse) || 0);
      }
      if ("maxPlayers" in cleanData) {
        cleanData.maxPlayers = sanitizeTeamMaxPlayers(cleanData.maxPlayers);
      }
      if (teamId) {
        await MongoTeam.findOneAndUpdate(
          { id: teamId },
          { $set: cleanData },
          { returnDocument: "after" }
        );
      }
      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, team: cleanData, teams }, { headers: NO_CACHE_HEADERS });
    }

    // 4. CREATE TEAM
    if (action === "create" || teamData) {
      const cleanData = { ...teamData };
      delete cleanData._id;
      delete cleanData.effectiveMaxPlayers;
      delete cleanData.spentPurse;
      delete cleanData.remainingPurse;
      delete cleanData.memberDetails;

      if (!cleanData.id) {
        cleanData.id = `team-${Date.now()}`;
      }
      if (cleanData.initialPurse !== undefined) {
        cleanData.initialPurse = Math.max(0, Number(cleanData.initialPurse) || 0);
      } else {
        const settingDoc = await MongoSetting.findOne({ key: "global_settings" }).lean();
        cleanData.initialPurse = Number(settingDoc?.value?.defaultTeamPurse) || 10000000;
      }
      cleanData.maxPlayers = "maxPlayers" in cleanData ? sanitizeTeamMaxPlayers(cleanData.maxPlayers) : null;
      await MongoTeam.create(cleanData);
      safeRevalidatePublic();
      const teams = await getPopulatedTeams();
      return NextResponse.json({ success: true, team: cleanData, teams }, { headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400, headers: NO_CACHE_HEADERS });
  } catch (err) {
    console.error("[Teams POST Error]:", err.message);
    return NextResponse.json({ success: false, error: err.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
