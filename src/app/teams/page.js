import {
  connectToDatabase,
  MongoTeam,
  MongoRegistration,
  MongoSetting
} from "@/lib/mongodb";
import { INITIAL_TEAMS, INITIAL_SETTINGS, getTeamSquadLimit } from "@/lib/constants";
import TeamsPortalClient from "@/components/TeamsPortalClient";

export const revalidate = 300;

export const metadata = {
  title: "Franchise Teams & Squads - Radhe Radhe Chasak GPL4",
  description: "Official team rosters, owners, captains, and auction pool players of Goregaon Premier League Season 4.",
  keywords: [
    "GPL Teams",
    "GPL Squads",
    "Radhe Radhe Chasak GPL4",
    "Sandeep Jadhav",
    "Radhe Radhe Foundation",
    "Tournament Managed by Balram Gupta (Ballu) & Mohsin Patel",
    "Sambhaji Maidan"
  ]
};

export default async function TeamsPage({ searchParams }) {
  const resolvedParams = searchParams ? await searchParams : {};
  const isPoolActive =
    resolvedParams.pool === "true" ||
    resolvedParams.pool === "1" ||
    resolvedParams.team === "all";

  let teams = INITIAL_TEAMS;
  let settings = INITIAL_SETTINGS;
  let players = [];

  try {
    await connectToDatabase();

    const [mongoTeams, mongoRegs, settingDoc] = await Promise.all([
      MongoTeam.find().lean(),
      MongoRegistration.aggregate([
        { $match: { $or: [{ teamId: { $exists: true, $ne: null, $ne: "" } }, { paymentStatus: "Approved" }] } },
        {
          $project: {
            id: 1,
            regNumber: 1,
            name: 1,
            speciality: 1,
            ward: 1,
            tshirtSize: 1,
            trackSize: 1,
            paymentStatus: 1,
            teamId: 1,
            soldPrice: 1,
            hasPhoto: { $gt: [{ $strLenCP: { $ifNull: ["$photoUrl", ""] } }, 50] },
            externalPhoto: {
              $cond: [
                {
                  $or: [
                    { $regexMatch: { input: { $ifNull: ["$photoUrl", ""] }, regex: "^http" } },
                    { $regexMatch: { input: { $ifNull: ["$photoUrl", ""] }, regex: "^/" } }
                  ]
                },
                "$photoUrl",
                null
              ]
            }
          }
        }
      ]),
      MongoSetting.findOne(
        { key: "global_settings" },
        {
          "value.bannerUrl": 0,
          "value.rulesPosterUrl": 0,
          "value.aboutPhotos": 0,
          "value.qrCodeImage": 0,
          "value.rules": 0,
          "value.adminPassword": 0,
          "value.adminUsername": 0
        }
      ).lean(),
    ]);

    if (settingDoc && settingDoc.value) {
      settings = { ...INITIAL_SETTINGS, ...settingDoc.value };
    }

    const regs = (mongoRegs || []).map((r) => {
      let photoUrl = "/images/avatar-placeholder.svg";
      if (r.externalPhoto && !r.externalPhoto.includes("placeholder")) {
        photoUrl = r.externalPhoto;
      } else if (r.hasPhoto) {
        photoUrl = `/api/player-photo?id=${r.id}&v=5`;
      }
      return {
        id: r.id,
        regNumber: r.regNumber || (r.id ? r.id.replace(/\D/g, "") : ""),
        name: r.name,
        speciality: r.speciality,
        ward: r.ward,
        tshirtSize: r.tshirtSize,
        trackSize: r.trackSize,
        paymentStatus: r.paymentStatus,
        photoUrl,
        teamId: r.teamId,
        soldPrice: Number(r.soldPrice) || 0
      };
    });
    players = regs;

    const defaultPurse = Number(settings.defaultTeamPurse) || 10000000;
    const rawTeams = mongoTeams && mongoTeams.length > 0 ? mongoTeams : INITIAL_TEAMS;

    teams = rawTeams.map((t) => {
      const initialPurse = typeof t.initialPurse === "number" ? t.initialPurse : defaultPurse;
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
        members: teamMembers.map((m) => m.id)
      };
    });
  } catch (err) {
    console.error("[Teams Page MongoDB Fetch Error]:", err.message);
  }

  return (
    <TeamsPortalClient
      teams={teams}
      players={players}
      settings={settings}
      initialPool={isPoolActive}
    />
  );
}
