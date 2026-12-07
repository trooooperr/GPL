import {
  connectToDatabase,
  MongoTeam,
  MongoRegistration,
  MongoRule,
  MongoFaq,
  MongoAward,
  MongoSetting
} from "@/lib/mongodb";
import { INITIAL_TEAMS, INITIAL_RULES, INITIAL_FAQS, INITIAL_AWARDS, INITIAL_SETTINGS, getTeamSquadLimit } from "@/lib/constants";
import HomeClient from "@/components/HomeClient";

export const revalidate = 300;

export const metadata = {
  title: "Goregaon Premier League (GPL) - Radhe Radhe Chashak",
  description: "Official website of Goregaon Premier League organised by Sandeep Jadhav (Founder, Radhe Radhe Foundation). Ward 51-54 Goregaon Purv Vidhan Sabha.",
  keywords: [
    "Goregaon Premier League",
    "GPL",
    "Radhe Radhe Chashak",
    "Sandeep Jadhav",
    "Radhe Radhe Foundation",
    "Tournament Managed by Balram Gupta (Ballu) & Mohsin Patel",
    "Ward 51",
    "Ward 54",
    "Sambhaji Maidan"
  ]
};

export default async function Home() {
  let teams = INITIAL_TEAMS;
  let rules = INITIAL_RULES;
  let faqs = INITIAL_FAQS;
  let awards = INITIAL_AWARDS;
  let settings = INITIAL_SETTINGS;
  let players = [];
  let stats = {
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
  };

  try {
    await connectToDatabase();

    const [
      mongoTeams,
      mongoRegs,
      ruleDoc,
      faqDoc,
      awardDoc,
      settingDoc,
      statusCounts
    ] = await Promise.all([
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
      MongoRule.findOne().lean(),
      MongoFaq.findOne().lean(),
      MongoAward.findOne().lean(),
      MongoSetting.findOne({ key: "global_settings" }).lean(),
      MongoRegistration.aggregate([
        { $group: { _id: "$paymentStatus", count: { $sum: 1 } } }
      ]).catch(() => [])
    ]);

    if (settingDoc && settingDoc.value) {
      settings = { ...INITIAL_SETTINGS, ...settingDoc.value };
    }

    if (ruleDoc && ruleDoc.rules && Array.isArray(ruleDoc.rules) && ruleDoc.rules.length > 0) {
      rules = ruleDoc.rules;
    }

    if (faqDoc && faqDoc.faqs && Array.isArray(faqDoc.faqs) && faqDoc.faqs.length > 0) {
      faqs = faqDoc.faqs;
    }

    if (awardDoc && awardDoc.awards && Array.isArray(awardDoc.awards) && awardDoc.awards.length > 0) {
      awards = awardDoc.awards;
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

    let total = 0;
    let approved = 0;
    let rejected = 0;
    let pending = 0;
    (statusCounts || []).forEach((c) => {
      const cnt = c.count || 0;
      total += cnt;
      if (c._id === "Approved") approved = cnt;
      else if (c._id === "Rejected") rejected = cnt;
      else if (c._id === "Pending") pending = cnt;
    });
    if (total === 0 && regs.length > 0) {
      total = regs.length;
      approved = regs.length;
    }
    const totalTeamsCount = teams.length || 10;
    const cap = settings.maxCapacity || 200;

    stats = {
      totalRegistrations: total,
      totalRegistered: total,
      approved,
      rejected,
      pending,
      available: Math.max(0, cap - approved),
      remainingSlots: Math.max(0, cap - approved),
      totalTeams: totalTeamsCount,
      maxCapacity: cap,
      registrationFee: settings.registrationFee || 100,
      upiId: settings.upiId || "shahbazkhandm@okhdfcbank"
    };
  } catch (e) {
    console.error("[Home Page MongoDB Error]:", e.message);
  }

  return (
    <HomeClient
      teams={teams}
      rules={rules}
      faqs={faqs}
      awards={awards}
      settings={settings}
      stats={stats}
      players={players}
    />
  );
}
