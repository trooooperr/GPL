import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyAuthCookie } from "@/lib/auth";
import { sendPlayerStatusEmail, sendTeamAssignmentEmail } from "@/lib/email";
import { connectToDatabase, MongoRegistration, MongoTeam, MongoSetting, syncRegistrationCounter } from "@/lib/mongodb";
import { INITIAL_SETTINGS, getTeamSquadLimit } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  "Pragma": "no-cache",
  "Expires": "0"
};

function mapPlayer(r) {
  let displayId = String(r.id || "");
  if (!/^\d{4}$/.test(displayId)) {
    if (/^\d{4}$/.test(String(r.regNumber || ""))) {
      displayId = String(r.regNumber);
    } else {
      const num = parseInt(r.regNumber, 10);
      if (!isNaN(num) && num > 0) {
        displayId = String(1000 + num);
      } else {
        const digits = displayId.replace(/\D/g, "");
        displayId = digits.length >= 4 ? digits.slice(-4) : "1001";
      }
    }
  }

  const hasPhoto = r.hasPhoto || (r.photoUrl && !r.photoUrl.includes("placeholder"));
  const photoUrl = hasPhoto
    ? (typeof r.photoUrl === "string" && (r.photoUrl.startsWith("/api/player-photo") || r.photoUrl.startsWith("http")) ? r.photoUrl : `/api/player-photo?id=${r.id}&v=5`)
    : "/images/avatar-placeholder.svg";

  const hasFront = r.hasFront || (r.aadhaarFrontUrl && !r.aadhaarFrontUrl.includes("placeholder"));
  const aadhaarFrontUrl = hasFront
    ? (typeof r.aadhaarFrontUrl === "string" && (r.aadhaarFrontUrl.startsWith("/api/player-photo") || r.aadhaarFrontUrl.startsWith("http")) ? r.aadhaarFrontUrl : `/api/player-photo?id=${r.id}&t=front&v=5`)
    : "/images/doc-placeholder.svg";

  const hasBack = r.hasBack || (r.aadhaarBackUrl && !r.aadhaarBackUrl.includes("placeholder"));
  const aadhaarBackUrl = hasBack
    ? (typeof r.aadhaarBackUrl === "string" && (r.aadhaarBackUrl.startsWith("/api/player-photo") || r.aadhaarBackUrl.startsWith("http")) ? r.aadhaarBackUrl : `/api/player-photo?id=${r.id}&t=back&v=5`)
    : "/images/doc-placeholder.svg";

  const hasProof = r.hasProof || (r.paymentProofUrl && !r.paymentProofUrl.includes("placeholder"));
  const paymentProofUrl = hasProof
    ? (typeof r.paymentProofUrl === "string" && (r.paymentProofUrl.startsWith("/api/player-photo") || r.paymentProofUrl.startsWith("http")) ? r.paymentProofUrl : `/api/player-photo?id=${r.id}&t=proof&v=5`)
    : "/images/payment-placeholder.svg";

  const hasCard = r.hasCard || (r.cardUrl && !r.cardUrl.includes("placeholder"));
  const cardUrl = hasCard
    ? (typeof r.cardUrl === "string" && r.cardUrl.startsWith("/api/player-photo") ? r.cardUrl : `/api/player-photo?id=${r.id}&t=card&v=5`)
    : null;

  return {
    id: r.id,
    displayId,
    regNumber: displayId,
    name: r.name,
    email: r.email,
    phone: (r.phone || "").replace(/\D/g, "").slice(0, 10),
    dob: r.dob,
    age: r.age || (r.dob && !isNaN(new Date(r.dob).getFullYear()) ? Math.max(10, Math.min(80, new Date().getFullYear() - new Date(r.dob).getFullYear())) : null),
    ward: r.ward || "Ward 51",
    speciality: r.speciality,
    tshirtSize: r.tshirtSize,
    trackSize: r.trackSize,
    utrNumber: (r.utrNumber && !r.utrNumber.toUpperCase().includes("FREE")) ? r.utrNumber : "",
    instagramHandle: (r.instagramHandle && !r.instagramHandle.toUpperCase().includes("FREE"))
      ? r.instagramHandle.replace(/^@/, "")
      : (r.utrNumber && !r.utrNumber.toUpperCase().includes("FREE") && r.utrNumber.startsWith("@") ? r.utrNumber.slice(1) : ""),
    amount: r.amount !== undefined ? r.amount : 0,
    paymentStatus: r.paymentStatus || "Pending",
    photoUrl,
    aadhaarFrontUrl,
    aadhaarBackUrl,
    paymentProofUrl,
    teamId: r.teamId || null,
    cardUrl,
    soldPrice: Number(r.soldPrice) || 0,
    notes: r.notes || "",
    registeredAt: r.registeredAt || r.createdAt || new Date().toISOString(),
    history: r.history || []
  };
}

async function getCalculatedStats(playersList, teamsCount = 10) {
  let approved = 0;
  let rejected = 0;
  let pending = 0;
  let total = 0;
  let maxCap = 200;

  try {
    const [regs, tCount, settingDoc] = await Promise.all([
      Array.isArray(playersList) ? Promise.resolve(playersList) : MongoRegistration.find({}, "paymentStatus").lean().exec().catch(() => []),
      MongoTeam.countDocuments().exec().catch(() => 10),
      MongoSetting.findOne(
        { key: "global_settings" },
        { "value.bannerUrl": 0, "value.rulesPosterUrl": 0, "value.aboutPhotos": 0, "value.qrCodeImage": 0, "value.rules": 0, "value.adminPassword": 0, "value.adminUsername": 0 }
      ).lean().catch(() => null)
    ]);

    playersList = Array.isArray(regs) ? regs : [];
    teamsCount = tCount || 10;
    if (settingDoc?.value?.maxCapacity) {
      maxCap = Number(settingDoc.value.maxCapacity) || 200;
    }

    if (Array.isArray(playersList)) {
      total = playersList.length;
      for (let i = 0; i < playersList.length; i++) {
        const item = playersList[i];
        if (!item) continue;
        const st = String(item.paymentStatus || "").toLowerCase();
        if (st === "approved") {
          approved++;
        } else if (st === "rejected") {
          rejected++;
        } else {
          pending++;
        }
      }
    }
  } catch (err) {
    console.error("[getCalculatedStats Error]:", err);
  }

  return {
    totalRegistrations: total,
    totalRegistered: total,
    approved,
    rejected,
    pending,
    available: Math.max(0, maxCap - approved),
    remainingSlots: Math.max(0, maxCap - approved),
    maxCapacity: maxCap,
    totalTeams: teamsCount || 10
  };
}

export async function GET(request) {
  const isAuthed = await verifyAuthCookie(request);
  if (!isAuthed) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    await connectToDatabase();

    // Auto-sanitize legacy free-follow strings in MongoDB in the background
    MongoRegistration.updateMany(
      { $or: [{ utrNumber: /FREE/i }, { instagramHandle: /FREE/i }] },
      { $set: { utrNumber: "", instagramHandle: "" } }
    ).catch(() => {});

    // Query players and teams count concurrently - project lightweight fields BEFORE sorting to bypass MongoDB 32MB in-memory sort limit and keep response lightweight (~16KB vs 20MB)
    const [players, teamsCount] = await Promise.all([
      MongoRegistration.aggregate([
        {
          $project: {
            id: 1,
            regNumber: 1,
            name: 1,
            email: 1,
            phone: 1,
            dob: 1,
            age: 1,
            ward: 1,
            speciality: 1,
            tshirtSize: 1,
            trackSize: 1,
            utrNumber: 1,
            instagramHandle: 1,
            amount: 1,
            paymentStatus: 1,
            teamId: 1,
            soldPrice: 1,
            notes: 1,
            registeredAt: 1,
            createdAt: 1,
            history: 1,
            hasPhoto: { $gt: [{ $strLenCP: { $ifNull: ["$photoUrl", ""] } }, 50] },
            hasFront: { $gt: [{ $strLenCP: { $ifNull: ["$aadhaarFrontUrl", ""] } }, 50] },
            hasBack: { $gt: [{ $strLenCP: { $ifNull: ["$aadhaarBackUrl", ""] } }, 50] },
            hasProof: { $gt: [{ $strLenCP: { $ifNull: ["$paymentProofUrl", ""] } }, 50] },
            hasCard: { $gt: [{ $strLenCP: { $ifNull: ["$cardUrl", ""] } }, 50] }
          }
        },
        { $sort: { createdAt: -1, registeredAt: -1 } }
      ]),
      MongoTeam.countDocuments().catch(() => 10)
    ]);

    const mapped = players.map(mapPlayer);
    const stats = await getCalculatedStats(mapped, teamsCount || 11);

    return NextResponse.json({ success: true, players: mapped, stats }, { headers: NO_CACHE_HEADERS });
  } catch (e) {
    console.error("[Admin Players GET Error]:", e.message);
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
    const { action, id, ids, status, notes, playerData, teamId, cardDataUrl, cardsMap, soldPrice } = body;

    // 0. BATCH UPDATE STATUS (Multiple Players)
    if (action === "batchStatus" && Array.isArray(ids) && ids.length > 0 && status) {
      const isRejected = status.toLowerCase() === "rejected";
      if (isRejected) {
        await MongoTeam.updateMany({}, { $pull: { members: { $in: ids } } });
      }

      const historyEntry = {
        timestamp: new Date().toISOString(),
        action: `BATCH_STATUS_${status.toUpperCase()}`,
        notes: notes || `Batch status updated to ${status}${isRejected ? " (Removed from team)" : ""}`
      };

      await MongoRegistration.updateMany(
        { id: { $in: ids } },
        {
          $set: {
            paymentStatus: status,
            ...(notes !== undefined ? { notes } : {}),
            ...(isRejected ? { teamId: null, soldPrice: 0 } : {})
          },
          $push: { history: historyEntry }
        }
      );

      if (status.toLowerCase() === "approved") {
        if (cardsMap && typeof cardsMap === "object") {
          for (const [pid, cardUrl] of Object.entries(cardsMap)) {
            if (cardUrl) {
              await MongoRegistration.updateOne({ id: pid }, { $set: { cardUrl } }).catch(() => {});
            }
          }
        }
        for (const pid of ids) {
          const p = await MongoRegistration.findOne({ id: pid }).lean();
          if (p) {
            const customCard = cardsMap?.[pid] || p.cardUrl;
            await sendPlayerStatusEmail(mapPlayer(p), "Approved", notes || "", customCard).catch(() => {});
          }
        }
      } else if (status.toLowerCase() === "rejected") {
        for (const pid of ids) {
          const p = await MongoRegistration.findOne({ id: pid }).lean();
          if (p) {
            await sendPlayerStatusEmail(mapPlayer(p), "Rejected", notes || "").catch(() => {});
          }
        }
      }

      const stats = await getCalculatedStats();
      try {
        revalidatePath("/");
        revalidatePath("/teams");
      } catch {}
      return NextResponse.json({ success: true, count: ids.length, stats }, { headers: NO_CACHE_HEADERS });
    }

    // 1. DELETE player
    if (action === "delete") {
      await MongoRegistration.findOneAndDelete({ id });
      await MongoTeam.updateMany({}, { $pull: { members: id } });
      await syncRegistrationCounter();
      const stats = await getCalculatedStats();
      try {
        revalidatePath("/");
        revalidatePath("/teams");
      } catch {}
      return NextResponse.json({ success: true, deletedId: id, stats }, { headers: NO_CACHE_HEADERS });
    }

    // 1b. BATCH DELETE players
    if (action === "batchDelete" && Array.isArray(ids) && ids.length > 0) {
      await MongoRegistration.deleteMany({ id: { $in: ids } });
      await MongoTeam.updateMany({}, { $pull: { members: { $in: ids } } });
      await syncRegistrationCounter();
      const stats = await getCalculatedStats();
      try {
        revalidatePath("/");
        revalidatePath("/teams");
      } catch {}
      return NextResponse.json({ success: true, count: ids.length, stats }, { headers: NO_CACHE_HEADERS });
    }

    // 1c. SYNC REGISTRATION COUNTER
    if (action === "syncCounter") {
      const maxId = await syncRegistrationCounter();
      return NextResponse.json({ success: true, maxId, nextId: maxId + 1 }, { headers: NO_CACHE_HEADERS });
    }

    // 1d. RESEQUENCE PLAYERS CONSECUTIVELY (1001, 1002...)
    if (action === "resequence") {
      const players = await MongoRegistration.find().sort({ createdAt: 1, registeredAt: 1 });
      let currentNum = 1001;
      for (const p of players) {
        const newId = String(currentNum);
        p.id = newId;
        p.regNumber = newId;
        await p.save();
        currentNum++;
      }
      await syncRegistrationCounter();
      const stats = await getCalculatedStats();
      return NextResponse.json({ success: true, count: players.length, stats }, { headers: NO_CACHE_HEADERS });
    }

    // 2. ASSIGN / UNASSIGN TEAM
    if (action === "assignTeam") {
      const regPlayer = await MongoRegistration.findOne({ id }, "id paymentStatus").lean();
      if (!regPlayer) {
        return NextResponse.json({ success: false, error: "Player not found" }, { status: 404, headers: NO_CACHE_HEADERS });
      }

      if (teamId && teamId !== "unassign" && teamId !== "") {
        if (regPlayer.paymentStatus !== "Approved") {
          return NextResponse.json(
            { success: false, error: "Only approved players can be assigned to a team. Please approve the player first." },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }

        const [team, settingDoc, activeCount] = await Promise.all([
          MongoTeam.findOne({ id: teamId }).lean(),
          MongoSetting.findOne(
            { key: "global_settings" },
            { "value.bannerUrl": 0, "value.rulesPosterUrl": 0, "value.aboutPhotos": 0, "value.qrCodeImage": 0, "value.rules": 0, "value.adminPassword": 0, "value.adminUsername": 0 }
          ).lean(),
          MongoRegistration.countDocuments({ teamId, id: { $ne: id } })
        ]);
        const settings = { ...INITIAL_SETTINGS, ...(settingDoc?.value || {}) };
        const effectiveMax = getTeamSquadLimit(team, settings);
        if (team && effectiveMax !== null && activeCount >= effectiveMax) {
          return NextResponse.json(
            { success: false, error: `Team is full (${activeCount}/${effectiveMax} players)` },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        const numericSoldPrice = Math.max(0, Number(soldPrice) || 0);
        await MongoTeam.updateMany({}, { $pull: { members: id } });
        await MongoTeam.findOneAndUpdate({ id: teamId }, { $addToSet: { members: id } });
        const updatedDoc = await MongoRegistration.findOneAndUpdate(
          { id },
          { teamId, soldPrice: numericSoldPrice },
          { new: true }
        ).lean();
        if (team && updatedDoc) {
          await sendTeamAssignmentEmail(updatedDoc, team).catch(() => {});
        }
      } else {
        await MongoTeam.updateMany({}, { $pull: { members: id } });
        await MongoRegistration.findOneAndUpdate({ id }, { teamId: null, soldPrice: 0 });
      }
      const stats = await getCalculatedStats();
      try {
        revalidatePath("/");
        revalidatePath("/teams");
      } catch {}
      return NextResponse.json({ success: true, id, teamId, stats }, { headers: NO_CACHE_HEADERS });
    }

    // 3. EDIT player
    if (action === "edit" && id && playerData) {
      const cleanPlayerData = { ...playerData };
      delete cleanPlayerData._id;
      if (cleanPlayerData.soldPrice !== undefined) {
        cleanPlayerData.soldPrice = Math.max(0, Number(cleanPlayerData.soldPrice) || 0);
      }

      // Protect stored documents from being overwritten by stream/placeholder URLs
      ["photoUrl", "aadhaarFrontUrl", "aadhaarBackUrl", "paymentProofUrl", "cardUrl"].forEach((f) => {
        if (typeof cleanPlayerData[f] === "string" && (cleanPlayerData[f].startsWith("/api/player-photo") || cleanPlayerData[f].includes("placeholder"))) {
          delete cleanPlayerData[f];
        }
      });

      if (cleanPlayerData.dob && !cleanPlayerData.age) {
        const birthDate = new Date(cleanPlayerData.dob);
        if (!isNaN(birthDate.getTime())) {
          const calculatedAge = Math.floor((Date.now() - birthDate.getTime()) / (365.25 * 24 * 3600 * 1000));
          if (calculatedAge > 0 && calculatedAge < 100) {
            cleanPlayerData.age = calculatedAge;
          }
        }
      }

      if (cleanPlayerData.age !== undefined && cleanPlayerData.age !== null) {
        cleanPlayerData.age = parseInt(cleanPlayerData.age, 10) || null;
      }
      
      // If paymentStatus is set to Rejected, automatically remove from team
      if (cleanPlayerData.paymentStatus && cleanPlayerData.paymentStatus.toLowerCase() === "rejected") {
        await MongoTeam.updateMany({}, { $pull: { members: id } });
        cleanPlayerData.teamId = null;
        cleanPlayerData.soldPrice = 0;
      }

      const old = await MongoRegistration.findOne({ id }, "paymentStatus notes").lean();
      const updated = await MongoRegistration.findOneAndUpdate(
        { id },
        { $set: cleanPlayerData },
        { new: true }
      ).lean();
      const mappedUpdated = mapPlayer(updated);

      if (
        cleanPlayerData.paymentStatus &&
        old?.paymentStatus !== cleanPlayerData.paymentStatus &&
        ["approved", "rejected"].includes(cleanPlayerData.paymentStatus.toLowerCase())
      ) {
        await sendPlayerStatusEmail(mappedUpdated, cleanPlayerData.paymentStatus, cleanPlayerData.notes || "").catch(() => {});
      }

      const stats = await getCalculatedStats();
      try {
        revalidatePath("/");
        revalidatePath("/teams");
      } catch {}
      return NextResponse.json({ success: true, player: mappedUpdated, stats }, { headers: NO_CACHE_HEADERS });
    }

    // 4. UPDATE STATUS (Approve / Reject / Pending)
    if (id && status) {
      const isRejected = status.toLowerCase() === "rejected";
      
      // If status is Rejected, automatically remove player from any team
      if (isRejected) {
        await MongoTeam.updateMany({}, { $pull: { members: id } });
      }

      const old = await MongoRegistration.findOne({ id }, "notes").lean();
      const historyEntry = {
        timestamp: new Date().toISOString(),
        action: `STATUS_CHANGE_${status.toUpperCase()}`,
        notes: notes || `Status updated to ${status}${isRejected ? " (Removed from team)" : ""}`
      };

      const updateFields = {
        paymentStatus: status,
        notes: notes !== undefined ? notes : (old?.notes || ""),
        ...(isRejected ? { teamId: null, soldPrice: 0 } : {}),
        ...(cardDataUrl ? { cardUrl: cardDataUrl } : {})
      };

      const updated = await MongoRegistration.findOneAndUpdate(
        { id },
        {
          $set: updateFields,
          $push: { history: historyEntry }
        },
        { new: true }
      ).lean();

      const mappedUpdated = mapPlayer(updated);

      if (["approved", "rejected"].includes(status.toLowerCase())) {
        await sendPlayerStatusEmail(mappedUpdated, status, notes || "", cardDataUrl || updated?.cardUrl).catch((err) => {
          console.error(`[Admin status email error for ${id}]:`, err.message);
        });
      }

      const stats = await getCalculatedStats();
      try {
        revalidatePath("/");
        revalidatePath("/teams");
      } catch {}
      return NextResponse.json({ success: true, player: mappedUpdated, stats }, { headers: NO_CACHE_HEADERS });
    }

    return NextResponse.json({ success: false, error: "Invalid action" }, { status: 400, headers: NO_CACHE_HEADERS });
  } catch (e) {
    console.error("[Admin Players POST Error]:", e.message);
    return NextResponse.json({ success: false, error: e.message }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
