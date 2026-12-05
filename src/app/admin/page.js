"use client";

import { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Users,
  Shirt,
  Download,
  Search,
  CheckCircle2,
  Loader2,
  XCircle,
  Clock,
  LogOut,
  Trophy,
  ExternalLink,
  Eye,
  RefreshCw,
  QrCode,
  FileText,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Edit,
  Check,
  UploadCloud,
  UserX,

  Maximize2,
  X,
  Image as ImageIcon,
  AlertTriangle,
  Menu,
  Phone,
  CreditCard,
  FileCheck,
  ChevronLeft,
  ChevronRight,
  Printer,
  CheckSquare,
  Square,
  HelpCircle,
  Share2,
  Award
} from "lucide-react";
import QRCode from "qrcode";
import { INITIAL_RULES, INITIAL_FAQS, INITIAL_AWARDS, getTeamSquadLimit } from "@/lib/constants";
import PlayerRegistrationCard, { renderPlayerCardToDataUrl } from "@/components/PlayerRegistrationCard";

function InstagramIcon({ className = "w-4 h-4" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5"/>
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>
    </svg>
  );
}

// Tracks in-flight per-team limit update requests so rapid Draft confirmation waits cleanly
const pendingTeamLimitUpdates = new Map();

export default function AdminDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("players"); // players | cards | teams | sizing | settings | rules | faqs | awards
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [toast, setToast] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);
  const [rules, setRules] = useState(INITIAL_RULES);
  const [faqs, setFaqs] = useState(INITIAL_FAQS);
  const [awards, setAwards] = useState(INITIAL_AWARDS);
  const [settings, setSettings] = useState({
    instagramUsername: "mi_sandeep_jadhav",
    registrationFee: 0,
    maxCapacity: 200,
    totalDraftPlayers: 150,
    defaultTeamPurse: 10000000,
    defaultTeamMaxPlayers: 15,
    dynamicTeamSize: false,
    adminEmail: "goregoanpremierleague04@gmail.com",
    registrationDeadline: "2026-11-28T09:00",
    registrationOpen: true
  });
  const [applySquadPolicyToAll, setApplySquadPolicyToAll] = useState(false);
  const [savingSquadPolicy, setSavingSquadPolicy] = useState(false);
  const [draftDefaultTeamMax, setDraftDefaultTeamMax] = useState(15);
  const [sizing, setSizing] = useState(null);
  const [sizingTeamFilter, setSizingTeamFilter] = useState("ALL");

  const [adminQrPreview, setAdminQrPreview] = useState("");

  // Search & Filters for Players
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [wardFilter, setWardFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [teamFilter, setTeamFilter] = useState("ALL");

  // Bulk Selection & Export Dropdown
  const [selectedIds, setSelectedIds] = useState([]);
  const [batchRejectModalOpen, setBatchRejectModalOpen] = useState(false);
  const [batchRejectReason, setBatchRejectReason] = useState("");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Client-side canvas image compression helper for admin edits
  const compressImageToDataUrl = (file, maxWidth = 800, quality = 0.65) => {
    return new Promise((resolve) => {
      if (!file) return resolve({ name: "", dataUrl: "" });
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxWidth || height > maxWidth) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxWidth) / height);
              height = maxWidth;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve({ name: file.name, dataUrl });
        };
        img.onerror = () => {
          const rawUrl = e.target.result || "";
          resolve({ name: file.name, dataUrl: rawUrl.length < 500000 ? rawUrl : "" });
        };
        img.src = e.target.result;
      };
      reader.onerror = () => resolve({ name: file.name, dataUrl: "" });
      reader.readAsDataURL(file);
    });
  };

  // Modals & Active Edit States
  const [inspectPlayer, setInspectPlayer] = useState(null);
  const [editPlayer, setEditPlayer] = useState(null);
  const [editTeam, setEditTeam] = useState(null);
  const [viewSquadTeam, setViewSquadTeam] = useState(null);
  const [fullScreenImage, setFullScreenImage] = useState(null); // { url, title }
  const [newRuleText, setNewRuleText] = useState("");
  const [editingRuleIdx, setEditingRuleIdx] = useState(null);
  const [editingRuleText, setEditingRuleText] = useState("");
  const [newFaqQ, setNewFaqQ] = useState("");
  const [newFaqA, setNewFaqA] = useState("");
  const [editingFaqIdx, setEditingFaqIdx] = useState(null);
  const [editingFaqQ, setEditingFaqQ] = useState("");
  const [editingFaqA, setEditingFaqA] = useState("");
  const [savingFaqs, setSavingFaqs] = useState(false);
  const [newAwardTitle, setNewAwardTitle] = useState("");
  const [newAwardValue, setNewAwardValue] = useState("");
  const [newAwardIcon, setNewAwardIcon] = useState("emoji_events");
  const [editingAwardIdx, setEditingAwardIdx] = useState(null);
  const [editingAwardTitle, setEditingAwardTitle] = useState("");
  const [editingAwardValue, setEditingAwardValue] = useState("");
  const [editingAwardIcon, setEditingAwardIcon] = useState("emoji_events");
  const [savingAwards, setSavingAwards] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [actionLoading, setActionLoading] = useState({}); // { [key]: true } for per-button loading
  const [savingRules, setSavingRules] = useState(false);
  const [savingTeam, setSavingTeam] = useState(false);
  const [rejectPlayerModal, setRejectPlayerModal] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);
  const [isSavingPlayer, setIsSavingPlayer] = useState(false);
  const [auctionDraftModal, setAuctionDraftModal] = useState(null); // { player, teamId, soldPrice }
  const [editPriceModal, setEditPriceModal] = useState(null); // { player, soldPrice }

  // Fast parallel dashboard data loader
  const loadAllData = async () => {
    try {
      const [resPlayers, resTeams, resSettings] = await Promise.all([
        fetch("/api/admin/players", { cache: "no-store" }),
        fetch("/api/admin/teams", { cache: "no-store" }),
        fetch("/api/admin/settings", { cache: "no-store" })
      ]);

      if (resPlayers.status === 401) {
        router.push("/admin/login");
        return;
      }

      const [dataPlayers, dataTeams, dataSettings] = await Promise.all([
        resPlayers.json().catch(() => ({})),
        resTeams.json().catch(() => ({})),
        resSettings.json().catch(() => ({}))
      ]);

      if (dataPlayers.success) {
        const playersList = dataPlayers.players || [];
        setPlayers(playersList);
        if (dataPlayers.stats) setStats(dataPlayers.stats);

        // Compute sizing matrix strictly for SOLD players
        const soldPlayers = playersList.filter((p) => p.teamId && p.teamId !== "unassign" && p.teamId !== "");
        const tshirts = {};
        const tracks = {};
        soldPlayers.forEach((p) => {
          const ts = p.tshirtSize || "Not specified";
          const trk = p.trackSize || "Not specified";
          tshirts[ts] = (tshirts[ts] || 0) + 1;
          tracks[trk] = (tracks[trk] || 0) + 1;
        });
        setSizing({
          tshirts,
          tracks,
          total: soldPlayers.length
        });
      }
      if (dataTeams.success) setTeams(dataTeams.teams || []);
      if (dataSettings.success) {
        const s = dataSettings.settings || {};
        setSettings(s);
        setDraftDefaultTeamMax(s.defaultTeamMaxPlayers || 15);
      }

      Promise.all([
        fetch("/api/admin/rules", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/admin/faqs", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
        fetch("/api/admin/awards", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}))
      ]).then(([dataRules, dataFaqs, dataAwards]) => {
        if (dataRules?.success && Array.isArray(dataRules.rules)) setRules(dataRules.rules);
        if (dataFaqs?.success && Array.isArray(dataFaqs.faqs)) setFaqs(dataFaqs.faqs);
        if (dataAwards?.success && Array.isArray(dataAwards.awards)) setAwards(dataAwards.awards);
      }).catch(() => {});

    } catch (err) {
      console.error("Dashboard data load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    async function initDashboard() {
      try {
        // Fast-path: Fetch core datasets concurrently
        const [resPlayers, resTeams, resSettings] = await Promise.all([
          fetch("/api/admin/players", { cache: "no-store" }),
          fetch("/api/admin/teams", { cache: "no-store" }),
          fetch("/api/admin/settings", { cache: "no-store" })
        ]);

        if (resPlayers.status === 401) {
          router.push("/admin/login");
          return;
        }

        const [dataPlayers, dataTeams, dataSettings] = await Promise.all([
          resPlayers.json().catch(() => ({})),
          resTeams.json().catch(() => ({})),
          resSettings.json().catch(() => ({}))
        ]);

        if (isMounted) {
          const playersList = dataPlayers.players || [];
          if (dataPlayers.success) {
            setPlayers(playersList);
            if (dataPlayers.stats) setStats(dataPlayers.stats);

            // Compute sizing matrix strictly for SOLD players
            const soldPlayers = playersList.filter((p) => p.teamId && p.teamId !== "unassign" && p.teamId !== "");
            const tshirts = {};
            const tracks = {};
            soldPlayers.forEach((p) => {
              const ts = p.tshirtSize || "Not specified";
              const trk = p.trackSize || "Not specified";
              tshirts[ts] = (tshirts[ts] || 0) + 1;
              tracks[trk] = (tracks[trk] || 0) + 1;
            });
            setSizing({
              tshirts,
              tracks,
              total: soldPlayers.length
            });
          }

          if (dataTeams.success) setTeams(dataTeams.teams || []);
          if (dataSettings.success) {
            const s = dataSettings.settings || {};
            setSettings(s);
            setDraftDefaultTeamMax(s.defaultTeamMaxPlayers || 15);
          }

          // Stop loading spinner immediately once primary dashboard is ready
          setLoading(false);
        }

        // Secondary background load: rules, faqs, and awards (non-blocking)
        Promise.all([
          fetch("/api/admin/rules", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
          fetch("/api/admin/faqs", { cache: "no-store" }).then((r) => r.json()).catch(() => ({})),
          fetch("/api/admin/awards", { cache: "no-store" }).then((r) => r.json()).catch(() => ({}))
        ]).then(([dataRules, dataFaqs, dataAwards]) => {
          if (!isMounted) return;
          if (dataRules.success && Array.isArray(dataRules.rules) && dataRules.rules.length > 0) {
            setRules(dataRules.rules);
          }
          if (dataFaqs.success && Array.isArray(dataFaqs.faqs) && dataFaqs.faqs.length > 0) {
            setFaqs(dataFaqs.faqs);
          }
          if (dataAwards.success && Array.isArray(dataAwards.awards) && dataAwards.awards.length > 0) {
            setAwards(dataAwards.awards);
          }
        }).catch(() => {});

      } catch (err) {
        console.error("Dashboard init error:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    initDashboard();
    return () => {
      isMounted = false;
    };
  }, [router]);

  // Update Dynamic QR Preview when Instagram handle changes
  useEffect(() => {
    async function genPreview() {
      try {
        const cleanHandle = (settings.instagramUsername || "mi_sandeep_jadhav").replace(/^@/, "").trim();
        const profileUrl = `https://instagram.com/${cleanHandle || "mi_sandeep_jadhav"}`;
        const dataUrl = await QRCode.toDataURL(profileUrl, {
          width: 260,
          margin: 1.5,
          color: { dark: "#081a36", light: "#ffffff" }
        });
        setAdminQrPreview(dataUrl);
      } catch (e) {}
    }
    genPreview();
  }, [settings.instagramUsername]);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((cur) => (cur?.message === message ? null : cur));
    }, 3500);
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  };

  // --- PLAYER ACTIONS (INSTANT OPTIMISTIC FEEDBACK) ---
  const handleUpdateStatus = async (playerId, newStatus, notes = "") => {
    const prevPlayers = players;
    const prevStats = stats;
    const prevTeams = teams;
    const targetPlayer = players.find((p) => p.id === playerId);
    const oldStatus = targetPlayer?.paymentStatus || "Pending";

    // 1. OPTIMISTIC UPDATE: Instant UI response in 0ms
    setPlayers((prev) =>
      prev.map((p) =>
        p.id === playerId
          ? {
              ...p,
              paymentStatus: newStatus,
              ...(newStatus === "Rejected" ? { teamId: null, notes } : { notes: notes || p.notes })
            }
          : p
      )
    );

    // If rejected, remove from any assigned team members locally
    if (newStatus === "Rejected") {
      setTeams((prev) =>
        prev.map((t) => ({
          ...t,
          members: (t.members || []).filter((mid) => mid !== playerId)
        }))
      );
    }

    // Instantly update stats counters
    setStats((prev) => {
      if (!prev || oldStatus === newStatus) return prev;
      const s = { ...prev };
      if (oldStatus === "Pending") s.pending = Math.max(0, (s.pending || 0) - 1);
      if (oldStatus === "Approved") s.approved = Math.max(0, (s.approved || 0) - 1);
      if (oldStatus === "Rejected") s.rejected = Math.max(0, (s.rejected || 0) - 1);

      if (newStatus === "Approved") s.approved = (s.approved || 0) + 1;
      if (newStatus === "Rejected") s.rejected = (s.rejected || 0) + 1;
      if (newStatus === "Pending") s.pending = (s.pending || 0) + 1;

      s.available = Math.max(0, (s.maxCapacity || 154) - s.approved);
      s.remainingSlots = s.available;
      return s;
    });

    if (inspectPlayer && inspectPlayer.id === playerId) {
      if (newStatus === "Rejected") {
        setInspectPlayer(null);
      } else {
        setInspectPlayer((prev) => (prev ? { ...prev, paymentStatus: newStatus } : null));
      }
    }

    showToast(
      `Marked as ${newStatus}!${newStatus === "Rejected" ? " Rejection notice queued." : ""}`,
      "success"
    );

    // 2. Perform DB update in background (lightweight & fast)
    try {
      let cardDataUrl = null;
      if (newStatus === "Approved" && targetPlayer) {
        try {
          const assignedTeam = teams.find((t) => t.id === targetPlayer.teamId);
          cardDataUrl = await renderPlayerCardToDataUrl({
            player: targetPlayer,
            regNum: targetPlayer.displayId || targetPlayer.id,
            photo: targetPlayer.photoUrl,
            status: "Approved",
            teamName: assignedTeam?.name,
            soldPrice: targetPlayer.soldPrice,
            teamLogo: assignedTeam?.logo,
            teams
          });
        } catch (e) {
          console.warn("[Card render error]:", e);
        }
      }

      const res = await fetch("/api/admin/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: playerId, status: newStatus, notes, cardDataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        // Rollback state on error
        setPlayers(prevPlayers);
        setStats(prevStats);
        setTeams(prevTeams);
        showToast(data.error || "Failed to update status on server", "error");
      } else if (data.stats) {
        setStats(data.stats);
      }
    } catch (err) {
      setPlayers(prevPlayers);
      setStats(prevStats);
      setTeams(prevTeams);
      showToast("Failed to update status: " + err.message, "error");
    }
  };

  const promptRejectPlayer = (player) => {
    setRejectPlayerModal(player);
    setRejectReason("Aadhaar card address not from Ward 51 or 54 (Goregaon Purv Vidhan Sabha)");
  };

  const handleConfirmReject = async (e) => {
    if (e) e.preventDefault();
    if (!rejectPlayerModal) return;
    const modalPlayer = rejectPlayerModal;
    const reason = rejectReason;
    setIsRejecting(false);
    setRejectPlayerModal(null);
    setRejectReason("");
    await handleUpdateStatus(modalPlayer.id, "Rejected", reason);
  };

  const handleSavePlayerEdit = async (e) => {
    e.preventDefault();
    setIsSavingPlayer(true);
    const prevPlayers = players;
    const prevInspect = inspectPlayer;

    // Optimistic update
    setPlayers((prev) =>
      prev.map((p) => (p.id === editPlayer.id ? { ...p, ...editPlayer } : p))
    );
    if (inspectPlayer && inspectPlayer.id === editPlayer.id) {
      setInspectPlayer((prev) => ({ ...prev, ...editPlayer }));
    }
    const targetPlayer = editPlayer;
    setEditPlayer(null);
    showToast("Player details updated!", "success");

    try {
      const res = await fetch("/api/admin/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          id: targetPlayer.id,
          playerData: targetPlayer
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setPlayers(prevPlayers);
        setInspectPlayer(prevInspect);
        showToast(data.error || "Failed to save player details", "error");
      } else {
        if (data.player) {
          setPlayers((prev) =>
            prev.map((p) => (p.id === data.player.id ? data.player : p))
          );
          if (inspectPlayer && inspectPlayer.id === data.player.id) {
            setInspectPlayer(data.player);
          }
        }
        if (data.stats) setStats(data.stats);
      }
    } catch (err) {
      setPlayers(prevPlayers);
      setInspectPlayer(prevInspect);
      showToast("Failed to update player: " + err.message, "error");
    } finally {
      setIsSavingPlayer(false);
    }
  };

  const handleDeletePlayer = (playerId) => {
    setConfirmModal({
      title: "Delete Player Registration",
      message: "Are you sure you want to permanently delete this registration? All submitted documents will be removed.",
      confirmText: "Yes, Delete Player",
      onConfirm: async () => {
        const prevPlayers = players;
        const prevStats = stats;

        // Optimistic delete
        setPlayers((prev) => prev.filter((p) => p.id !== playerId));
        if (inspectPlayer && inspectPlayer.id === playerId) setInspectPlayer(null);
        showToast("Player registration deleted!", "success");

        try {
          const res = await fetch("/api/admin/players", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", id: playerId }),
          });
          const data = await res.json();
          if (!data.success) {
            setPlayers(prevPlayers);
            setStats(prevStats);
            showToast(data.error || "Failed to delete player", "error");
          } else if (data.stats) {
            setStats(data.stats);
          }
        } catch (err) {
          setPlayers(prevPlayers);
          setStats(prevStats);
          showToast("Failed to delete player: " + err.message, "error");
        }
      }
    });
  };

  // --- TEAM ASSIGNMENT & AUCTION BIDDING (ZERO DELAY OPTIMISTIC FEEDBACK) ---
  const handleAssignTeam = async (playerId, teamId, soldPrice = 0) => {
    const cleanTeamId = teamId && teamId !== "unassign" && teamId !== "" ? teamId : null;
    const targetPlayer = players.find((p) => p.id === playerId);

    if (cleanTeamId && targetPlayer && targetPlayer.paymentStatus !== "Approved") {
      showToast("Only approved players can be assigned to a team. Please approve the player first.", "error");
      return;
    }

    const numericSoldPrice = cleanTeamId ? Math.max(0, Number(soldPrice) || 0) : 0;
    const prevPlayers = players;
    const prevTeams = teams;

    // 1. OPTIMISTIC UPDATE: Instant dropdown change and squad count update
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, teamId: cleanTeamId, soldPrice: numericSoldPrice } : p))
    );

    setTeams((prev) =>
      prev.map((t) => {
        const withoutPlayer = (t.members || []).filter((mid) => mid !== playerId);
        if (cleanTeamId && t.id === cleanTeamId) {
          return { ...t, members: [...withoutPlayer, playerId] };
        }
        return { ...t, members: withoutPlayer };
      })
    );

    const teamObj = teams.find((t) => t.id === cleanTeamId);
    showToast(
      cleanTeamId
        ? `Drafted to ${teamObj?.name || "team"}${numericSoldPrice > 0 ? ` for ${numericSoldPrice.toLocaleString("en-IN")}` : ""}!`
        : "Player unassigned from team.",
      "success"
    );

    // 2. Perform background DB update without blocking UI
    try {
      if (cleanTeamId && pendingTeamLimitUpdates.has(cleanTeamId)) {
        await pendingTeamLimitUpdates.get(cleanTeamId).catch(() => {});
      }

      let newCardDataUrl = null;
      if (cleanTeamId && targetPlayer) {
        try {
          const assignedTeam = teamObj;
          newCardDataUrl = await renderPlayerCardToDataUrl({
            player: { ...targetPlayer, teamId: cleanTeamId, soldPrice: numericSoldPrice },
            regNum: targetPlayer.displayId || targetPlayer.id,
            photo: targetPlayer.photoUrl,
            status: "Approved",
            teamName: assignedTeam?.name,
            soldPrice: numericSoldPrice,
            teamLogo: assignedTeam?.logo,
            teams
          });
        } catch (e) {
          console.warn("[Draft Card Render Notice]:", e);
        }
      }

      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "assign", playerId, teamId: cleanTeamId, soldPrice: numericSoldPrice, cardDataUrl: newCardDataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        // Rollback on server rejection (e.g. squad full)
        setPlayers(prevPlayers);
        setTeams(prevTeams);
        showToast(data.error || "Failed to assign team", "error");
      } else if (data.teams) {
        setTeams(data.teams);
      }
    } catch (err) {
      setPlayers(prevPlayers);
      setTeams(prevTeams);
      showToast("Failed to assign team: " + err.message, "error");
    }
  };

  // --- UPDATE PLAYER AUCTION SOLD PRICE DIRECTLY ---
  const handleUpdateSoldPrice = async (playerId, newSoldPrice) => {
    const numericSoldPrice = Math.max(0, Number(newSoldPrice) || 0);
    const prevPlayers = players;

    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, soldPrice: numericSoldPrice } : p))
    );
    showToast(`Updated sold price to ${numericSoldPrice.toLocaleString("en-IN")}`, "success");

    try {
      const targetPlayer = players.find((p) => p.id === playerId);
      let newCardDataUrl = null;
      if (targetPlayer?.teamId) {
        try {
          const assignedTeam = teams.find((t) => t.id === targetPlayer.teamId);
          newCardDataUrl = await renderPlayerCardToDataUrl({
            player: { ...targetPlayer, soldPrice: numericSoldPrice },
            regNum: targetPlayer.displayId || targetPlayer.id,
            photo: targetPlayer.photoUrl,
            status: "Approved",
            teamName: assignedTeam?.name,
            soldPrice: numericSoldPrice,
            teamLogo: assignedTeam?.logo,
            teams
          });
        } catch (e) {}
      }

      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "updateSoldPrice", playerId, soldPrice: numericSoldPrice, cardDataUrl: newCardDataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setPlayers(prevPlayers);
        showToast(data.error || "Failed to update price", "error");
      } else if (data.teams) {
        setTeams(data.teams);
      }
    } catch (err) {
      setPlayers(prevPlayers);
      showToast("Failed to update price: " + err.message, "error");
    }
  };

  // --- SETTINGS SAVE ---
  const getSquadLimit = (team) => getTeamSquadLimit(team, settings);

  const handleQuickUpdateTeamLimit = async (teamId, newMaxPlayers) => {
    const prevTeams = teams;
    const targetTeam = teams.find((t) => t.id === teamId);
    const resolvedNextLimit = getTeamSquadLimit({ maxPlayers: newMaxPlayers }, settings);

    setTeams((prev) =>
      prev.map((t) =>
        t.id === teamId
          ? { ...t, maxPlayers: newMaxPlayers, effectiveMaxPlayers: resolvedNextLimit }
          : t
      )
    );

    const msgLabel =
      newMaxPlayers === 0
        ? "Dynamic / Unlimited"
        : newMaxPlayers === null
        ? `Default (${settings.dynamicTeamSize ? "Dynamic" : (settings.defaultTeamMaxPlayers || 15)})`
        : `${newMaxPlayers} Players`;
    showToast(`${targetTeam?.name || "Team"} squad limit set to ${msgLabel}!`, "success");

    const reqPromise = (async () => {
      try {
        const res = await fetch("/api/admin/teams", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "updateLimit", teamId, maxPlayers: newMaxPlayers }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          setTeams(prevTeams);
          showToast(data.error || "Failed to update team limit", "error");
        } else if (data.teams) {
          setTeams(data.teams);
        }
      } catch (err) {
        setTeams(prevTeams);
        showToast("Failed to update team limit: " + err.message, "error");
      } finally {
        if (pendingTeamLimitUpdates.get(teamId) === reqPromise) {
          pendingTeamLimitUpdates.delete(teamId);
        }
      }
    })();

    pendingTeamLimitUpdates.set(teamId, reqPromise);
    await reqPromise;
  };

  const handleResetAllTeamLimits = async () => {
    const prevTeams = teams;
    setSavingSquadPolicy(true);
    try {
      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resetAllLimits" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.teams) setTeams(data.teams);
        showToast("All teams reset to follow the global squad limit setting!", "success");
      } else {
        setTeams(prevTeams);
        showToast(data.error || "Failed to reset team limits", "error");
      }
    } catch (err) {
      setTeams(prevTeams);
      showToast("Failed to reset team limits: " + err.message, "error");
    } finally {
      setSavingSquadPolicy(false);
    }
  };

  const handleSaveGlobalSquadPolicy = async (nextDynamic, nextDefaultMax, resetAllCustom = false) => {
    setSavingSquadPolicy(true);
    const sanitizedDefault = Math.max(1, parseInt(nextDefaultMax, 10) || 15);
    const updatedPayload = {
      ...settings,
      dynamicTeamSize: Boolean(nextDynamic),
      defaultTeamMaxPlayers: sanitizedDefault,
      _applySquadPolicyToAllTeams: Boolean(resetAllCustom)
    };
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedPayload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setSettings(data.settings);
        setDraftDefaultTeamMax(data.settings?.defaultTeamMaxPlayers || sanitizedDefault);
        const resTeams = await fetch("/api/admin/teams", { cache: "no-store" });
        const dataTeams = await resTeams.json().catch(() => ({}));
        if (dataTeams.success && dataTeams.teams) {
          setTeams(dataTeams.teams);
        }
        showToast(
          data.settings?.dynamicTeamSize
            ? "Global team limit switched to Dynamic / Unlimited!"
            : `Global default team limit updated to ${data.settings?.defaultTeamMaxPlayers || sanitizedDefault} players!`,
          "success"
        );
      } else {
        showToast(data.error || "Failed to update squad limit settings", "error");
      }
    } catch (err) {
      showToast("Failed to update squad settings: " + err.message, "error");
    } finally {
      setSavingSquadPolicy(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg("");
    try {
      const sanitizedDefaultMax = Math.max(1, parseInt(settings.defaultTeamMaxPlayers, 10) || 15);
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settings,
          defaultTeamMaxPlayers: sanitizedDefaultMax,
          _applySquadPolicyToAllTeams: applySquadPolicyToAll
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSettings(data.settings);
        setDraftDefaultTeamMax(data.settings?.defaultTeamMaxPlayers || sanitizedDefaultMax);
        setApplySquadPolicyToAll(false);
        if (data.settings?.maxCapacity) {
          const cap = Number(data.settings.maxCapacity);
          setStats((prev) => ({
            ...prev,
            maxCapacity: cap,
            available: Math.max(0, cap - (prev?.approved || 0)),
            remainingSlots: Math.max(0, cap - (prev?.approved || 0))
          }));
        }
        // Reload populated teams so purse and effective squad limits stay 100% synced
        fetch("/api/admin/teams", { cache: "no-store" })
          .then((r) => r.json())
          .then((tData) => {
            if (tData.success && tData.teams) setTeams(tData.teams);
          })
          .catch(() => {});
        setSettingsMsg("Settings & Tournament configuration updated successfully!");
        setTimeout(() => setSettingsMsg(""), 3000);
      }
    } catch (err) {
      showToast("Failed to save settings: " + err.message, "error");
    } finally {
      setSavingSettings(false);
    }
  };

  // --- ABOUT PHOTOS MANAGEMENT ---
  const handleReplacePhoto = async (idx, e) => {
    const file = e.target.files[0];
    if (!file) return;
    const { dataUrl } = await compressImageToDataUrl(file, 1200, 0.80);
    if (!dataUrl) return;
    const newPhotos = [...(settings.aboutPhotos || [])];
    newPhotos[idx] = dataUrl;
    setSettings({ ...settings, aboutPhotos: newPhotos });
  };
  const handleNewPhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const { dataUrl } = await compressImageToDataUrl(file, 1200, 0.80);
    if (!dataUrl) return;
    setSettings({ ...settings, aboutPhotos: [...(settings.aboutPhotos || []), dataUrl] });
  };
  const handleRemovePhoto = (idx) => {
    const newPhotos = (settings.aboutPhotos || []).filter((_, i) => i !== idx);
    setSettings({ ...settings, aboutPhotos: newPhotos });
  };

  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { dataUrl } = await compressImageToDataUrl(file, 2560, 0.88);
    if (!dataUrl) return;
    setSettings((prev) => ({ ...prev, bannerUrl: dataUrl }));
    showToast("New Hero Banner selected! Click 'Save Tournament Settings' to publish.", "info");
  };

  const handleRulesPosterUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { dataUrl } = await compressImageToDataUrl(file, 1600, 0.85);
    if (!dataUrl) return;
    setSettings((prev) => ({ ...prev, rulesPosterUrl: dataUrl }));
    showToast("New Rules Poster selected! Click 'Save Tournament Settings' to publish.", "info");
  };

  // --- TEAM SAVE & LOGO UPLOAD ---
  const handleSaveTeam = async (e) => {
    e.preventDefault();
    setSavingTeam(true);
    const normalizedTeam = {
      ...editTeam,
      maxPlayers:
        editTeam.maxPlayers === ""
          ? Number(settings.defaultTeamMaxPlayers) || 15
          : editTeam.maxPlayers
    };
    try {
      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: normalizedTeam.id ? "update" : "create",
          teamId: normalizedTeam.id,
          teamData: normalizedTeam
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTeams(data.teams);
        setEditTeam(null);
        showToast("Team saved successfully!", "success");
      } else {
        showToast("Failed to save team: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Failed to save team: " + err.message, "error");
    } finally {
      setSavingTeam(false);
    }
  };

  const handleDeleteTeam = (teamId) => {
    setConfirmModal({
      title: "Delete Team",
      message: "Are you sure you want to delete this team? Assigned players will be unassigned.",
      confirmText: "Delete Team",
      onConfirm: async () => {
        try {
          const res = await fetch("/api/admin/teams", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "delete", teamId }),
          });
          const data = await res.json();
          if (data.success) {
            setTeams(data.teams);
            setPlayers(prev => prev.map(p => p.teamId === teamId ? { ...p, teamId: null } : p));
            showToast("Team deleted successfully!", "success");
          }
        } catch (err) {
          showToast("Failed to delete team: " + err.message, "error");
        }
      }
    });
  };

  const handleUploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const compressed = await compressImageToDataUrl(file, 240, 0.7);
      if (compressed && compressed.dataUrl) {
        setEditTeam((prev) => ({ ...prev, logo: compressed.dataUrl }));
        showToast("Logo optimized successfully!", "success");
      } else {
        const form = new FormData();
        form.append("file", file);
        form.append("prefix", "team_logo");
        const res = await fetch("/api/admin/upload", { method: "POST", body: form });
        const data = await res.json();
        if (data.success) {
          setEditTeam((prev) => ({ ...prev, logo: data.url }));
        }
      }
    } catch (err) {
      showToast("Logo upload failed: " + err.message, "error");
    } finally {
      setUploadingLogo(false);
    }
  };

  // --- RULES MANAGER ---
  const handleAddRule = async () => {
    if (!newRuleText.trim()) return;
    setSavingRules(true);
    const updated = [...rules, newRuleText.trim()];
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setRules(data.rules);
        setNewRuleText("");
        showToast("Rule added successfully!", "success");
      } else {
        showToast("Failed to add rule: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Failed to add rule: " + err.message, "error");
    } finally {
      setSavingRules(false);
    }
  };

  const handleDeleteRule = async (idx) => {
    const updated = rules.filter((_, i) => i !== idx);
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: updated }),
      });
      const data = await res.json();
      if (data.success) setRules(data.rules);
    } catch (err) {
      showToast("Failed to delete rule: " + err.message, "error");
    }
  };

  const handleStartEditRule = (idx, text) => {
    setEditingRuleIdx(idx);
    setEditingRuleText(text);
  };

  const handleCancelEditRule = () => {
    setEditingRuleIdx(null);
    setEditingRuleText("");
  };

  const handleSaveEditRule = async (idx) => {
    if (!editingRuleText.trim()) return;
    const updated = [...rules];
    updated[idx] = editingRuleText.trim();
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setRules(data.rules);
        setEditingRuleIdx(null);
        setEditingRuleText("");
        showToast("Rule updated successfully!", "success");
      }
    } catch (err) {
      showToast("Failed to update rule: " + err.message, "error");
    }
  };

  const handleMoveRule = async (idx, direction) => {
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= rules.length) return;
    const updated = [...rules];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setRules(data.rules);
      }
    } catch (err) {
      showToast("Failed to move rule: " + err.message, "error");
    }
  };

  // --- FAQS MANAGER ---
  const handleAddFaq = async () => {
    if (!newFaqQ.trim() || !newFaqA.trim()) {
      showToast("Please enter both question and answer", "error");
      return;
    }
    setSavingFaqs(true);
    const updated = [...faqs, { q: newFaqQ.trim(), a: newFaqA.trim() }];
    try {
      const res = await fetch("/api/admin/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqs: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setFaqs(data.faqs);
        setNewFaqQ("");
        setNewFaqA("");
        showToast("FAQ added successfully!", "success");
      } else {
        showToast("Failed to add FAQ: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Failed to add FAQ: " + err.message, "error");
    } finally {
      setSavingFaqs(false);
    }
  };

  const handleDeleteFaq = async (idx) => {
    const updated = faqs.filter((_, i) => i !== idx);
    try {
      const res = await fetch("/api/admin/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqs: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setFaqs(data.faqs);
        showToast("FAQ deleted", "success");
      } else {
        showToast("Failed to delete FAQ: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Failed to delete FAQ: " + err.message, "error");
    }
  };

  const handleStartEditFaq = (idx, faq) => {
    setEditingFaqIdx(idx);
    setEditingFaqQ(faq.q);
    setEditingFaqA(faq.a);
  };

  const handleCancelEditFaq = () => {
    setEditingFaqIdx(null);
    setEditingFaqQ("");
    setEditingFaqA("");
  };

  const handleSaveEditFaq = async (idx) => {
    if (!editingFaqQ.trim() || !editingFaqA.trim()) {
      showToast("Both question and answer are required", "error");
      return;
    }
    const updated = [...faqs];
    updated[idx] = { q: editingFaqQ.trim(), a: editingFaqA.trim() };
    try {
      const res = await fetch("/api/admin/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqs: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setFaqs(data.faqs);
        setEditingFaqIdx(null);
        setEditingFaqQ("");
        setEditingFaqA("");
        showToast("FAQ updated successfully!", "success");
      } else {
        showToast("Failed to update FAQ: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Failed to update FAQ: " + err.message, "error");
    }
  };

  const handleMoveFaq = async (idx, direction) => {
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= faqs.length) return;
    const updated = [...faqs];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    try {
      const res = await fetch("/api/admin/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqs: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setFaqs(data.faqs);
      }
    } catch (err) {
      showToast("Failed to move FAQ: " + err.message, "error");
    }
  };

  // --- AWARDS / FEATURES MANAGER ---
  const handleAddAward = async () => {
    if (!newAwardTitle.trim() || !newAwardValue.trim()) {
      showToast("Please enter both title and prize / feature details", "error");
      return;
    }
    setSavingAwards(true);
    const updated = [
      ...awards,
      {
        title: newAwardTitle.trim(),
        value: newAwardValue.trim(),
        iconName: newAwardIcon.trim() || "emoji_events"
      }
    ];
    try {
      const res = await fetch("/api/admin/awards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ awards: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setAwards(data.awards);
        setNewAwardTitle("");
        setNewAwardValue("");
        setNewAwardIcon("emoji_events");
        showToast("Award / Feature card added successfully!", "success");
      } else {
        showToast("Failed to add award: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Failed to add award: " + err.message, "error");
    } finally {
      setSavingAwards(false);
    }
  };

  const handleDeleteAward = async (idx) => {
    const updated = awards.filter((_, i) => i !== idx);
    try {
      const res = await fetch("/api/admin/awards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ awards: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setAwards(data.awards);
        showToast("Award card removed", "success");
      }
    } catch (err) {
      showToast("Failed to delete award: " + err.message, "error");
    }
  };

  const handleStartEditAward = (idx, item) => {
    setEditingAwardIdx(idx);
    setEditingAwardTitle(item.title || "");
    setEditingAwardValue(item.value || "");
    setEditingAwardIcon(item.iconName || "emoji_events");
  };

  const handleCancelEditAward = () => {
    setEditingAwardIdx(null);
    setEditingAwardTitle("");
    setEditingAwardValue("");
    setEditingAwardIcon("emoji_events");
  };

  const handleSaveEditAward = async (idx) => {
    if (!editingAwardTitle.trim() || !editingAwardValue.trim()) {
      showToast("Both title and prize details are required", "error");
      return;
    }
    const updated = [...awards];
    updated[idx] = {
      title: editingAwardTitle.trim(),
      value: editingAwardValue.trim(),
      iconName: editingAwardIcon.trim() || "emoji_events"
    };
    try {
      const res = await fetch("/api/admin/awards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ awards: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setAwards(data.awards);
        setEditingAwardIdx(null);
        setEditingAwardTitle("");
        setEditingAwardValue("");
        showToast("Award card updated successfully!", "success");
      } else {
        showToast("Failed to update: " + (data.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Failed to update award: " + err.message, "error");
    }
  };

  const handleMoveAward = async (idx, direction) => {
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= awards.length) return;
    const updated = [...awards];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    try {
      const res = await fetch("/api/admin/awards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ awards: updated }),
      });
      const data = await res.json();
      if (data.success) {
        setAwards(data.awards);
      }
    } catch (err) {
      showToast("Failed to move card: " + err.message, "error");
    }
  };

  const handleResetAwards = async () => {
    setConfirmModal({
      title: "Reset Awards to Default?",
      message: "This will restore the original 9 tournament awards and prizes cards (Winner ₹50,000, Runner-up ₹35,000, Man of Series ₹5,000, etc.).",
      confirmText: "Yes, Reset to Default",
      onConfirm: async () => {
        try {
          const res = await fetch("/api/admin/awards", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ awards: INITIAL_AWARDS }),
          });
          const data = await res.json();
          if (data.success) {
            setAwards(data.awards);
            showToast("Awards reset to default successfully!", "success");
          }
        } catch (err) {
          showToast("Failed to reset awards: " + err.message, "error");
        }
      }
    });
  };

  // Filtered Players with role, team, and registration number search
  const filteredPlayers = players.filter((p) => {
    const matchesQuery =
      searchQuery === "" ||
      p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.phone?.includes(searchQuery) ||
      p.id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(p.regNumber || "").includes(searchQuery) ||
      p.utrNumber?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      statusFilter === "ALL" || p.paymentStatus === statusFilter;

    const matchesWard =
      wardFilter === "ALL" || p.ward === wardFilter;

    const matchesRole =
      roleFilter === "ALL" ||
      p.speciality?.toLowerCase().includes(roleFilter.toLowerCase());

    const matchesTeam =
      teamFilter === "ALL"
        ? true
        : teamFilter === "UNASSIGNED"
        ? !p.teamId
        : teamFilter === "ASSIGNED"
        ? !!p.teamId
        : p.teamId === teamFilter;

    return matchesQuery && matchesStatus && matchesWard && matchesRole && matchesTeam;
  });

  // Bulk Selection Handlers
  const allFilteredSelected =
    filteredPlayers.length > 0 &&
    filteredPlayers.every((p) => selectedIds.includes(p.id));

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredPlayers.map((p) => p.id));
    }
  };

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBatchApprove = async () => {
    if (selectedIds.length === 0) return;
    const idsToApprove = [...selectedIds];
    const prevPlayers = players;
    const prevStats = stats;

    setPlayers((prev) =>
      prev.map((p) => (idsToApprove.includes(p.id) ? { ...p, paymentStatus: "Approved" } : p))
    );
    setSelectedIds([]);
    showToast(`${idsToApprove.length} players marked as Approved!`, "success");

    try {
      const cardsMap = {};
      for (const id of idsToApprove) {
        const target = players.find((p) => p.id === id);
        if (target) {
          try {
            const assignedTeam = teams.find((t) => t.id === target.teamId);
            const dataUrl = await renderPlayerCardToDataUrl({
              player: target,
              regNum: target.displayId || target.id,
              photo: target.photoUrl,
              status: "Approved",
              teamName: assignedTeam?.name,
              soldPrice: target.soldPrice,
              teamLogo: assignedTeam?.logo,
              teams
            });
            if (dataUrl) cardsMap[id] = dataUrl;
          } catch (e) {
            console.warn("[Batch card render notice]:", e);
          }
        }
      }

      const res = await fetch("/api/admin/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "batchStatus", ids: idsToApprove, status: "Approved", cardsMap }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setPlayers(prevPlayers);
        setStats(prevStats);
        showToast(data.error || "Batch approval failed", "error");
      } else if (data.stats) {
        setStats(data.stats);
      }
    } catch (err) {
      setPlayers(prevPlayers);
      setStats(prevStats);
      showToast("Network error: " + err.message, "error");
    }
  };

  const handleConfirmBatchReject = async () => {
    if (selectedIds.length === 0) return;
    const idsToReject = [...selectedIds];
    const reason = batchRejectReason || "Aadhaar address not from Ward 51/54 (Goregaon Purv Vidhan Sabha)";
    const prevPlayers = players;
    const prevStats = stats;
    const prevTeams = teams;

    setPlayers((prev) =>
      prev.map((p) =>
        idsToReject.includes(p.id)
          ? { ...p, paymentStatus: "Rejected", teamId: null, notes: reason }
          : p
      )
    );
    setTeams((prev) =>
      prev.map((t) => ({
        ...t,
        members: (t.members || []).filter((mid) => !idsToReject.includes(mid))
      }))
    );
    setSelectedIds([]);
    setBatchRejectModalOpen(false);
    setBatchRejectReason("");
    showToast(`${idsToReject.length} players marked as Rejected!`, "success");

    try {
      const res = await fetch("/api/admin/players", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "batchStatus",
          ids: idsToReject,
          status: "Rejected",
          notes: reason
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setPlayers(prevPlayers);
        setStats(prevStats);
        setTeams(prevTeams);
        showToast(data.error || "Batch rejection failed", "error");
      } else if (data.stats) {
        setStats(data.stats);
      }
    } catch (err) {
      setPlayers(prevPlayers);
      setStats(prevStats);
      setTeams(prevTeams);
      showToast("Network error: " + err.message, "error");
    }
  };

  const handleBatchAssignTeam = async (teamId) => {
    if (selectedIds.length === 0) return;
    const cleanTeamId = teamId && teamId !== "unassign" && teamId !== "" ? teamId : null;

    // Filter out rejected players when assigning to a team
    const rejectedCount = players.filter(
      (p) => selectedIds.includes(p.id) && p.paymentStatus === "Rejected"
    ).length;
    const eligiblePlayers = cleanTeamId
      ? players.filter((p) => selectedIds.includes(p.id) && p.paymentStatus !== "Rejected")
      : players.filter((p) => selectedIds.includes(p.id));

    if (cleanTeamId && eligiblePlayers.length === 0) {
      showToast("Selected players are all rejected and cannot be assigned to any team.", "error");
      return;
    }

    const idsToAssign = eligiblePlayers.map((p) => p.id);
    const targetTeam = teams.find((t) => t.id === cleanTeamId);

    if (cleanTeamId && targetTeam) {
      const teamLimit = getSquadLimit(targetTeam);
      if (teamLimit !== null) {
        const currentInTarget = players.filter(
          (p) => p.teamId === cleanTeamId && !idsToAssign.includes(p.id)
        ).length;
        const slotsLeft = Math.max(0, teamLimit - currentInTarget);
        if (idsToAssign.length > slotsLeft) {
          showToast(
            `Only ${slotsLeft} slot(s) remaining in ${targetTeam.name} (Max: ${teamLimit}). Increase the team limit or make it Dynamic.`,
            "error"
          );
          return;
        }
      }
    }

    const prevPlayers = players;
    const prevTeams = teams;

    setPlayers((prev) =>
      prev.map((p) => (idsToAssign.includes(p.id) ? { ...p, teamId: cleanTeamId } : p))
    );
    setTeams((prev) =>
      prev.map((t) => {
        const without = (t.members || []).filter((mid) => !idsToAssign.includes(mid));
        if (cleanTeamId && t.id === cleanTeamId) {
          return { ...t, members: [...without, ...idsToAssign] };
        }
        return { ...t, members: without };
      })
    );
    setSelectedIds([]);
    showToast(
      cleanTeamId
        ? `${idsToAssign.length} players assigned to ${targetTeam?.name || "team"}!${rejectedCount > 0 ? ` (${rejectedCount} rejected players skipped)` : ""}`
        : `${idsToAssign.length} players unassigned from teams.`,
      "success"
    );

    try {
      if (cleanTeamId && pendingTeamLimitUpdates.has(cleanTeamId)) {
        await pendingTeamLimitUpdates.get(cleanTeamId).catch(() => {});
      }
      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "batchAssign", playerIds: idsToAssign, teamId: cleanTeamId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setPlayers(prevPlayers);
        setTeams(prevTeams);
        showToast(data.error || "Batch team assignment failed", "error");
      } else if (data.teams) {
        setTeams(data.teams);
      }
    } catch (err) {
      setPlayers(prevPlayers);
      setTeams(prevTeams);
      showToast("Network error: " + err.message, "error");
    }
  };

  // Inspect Player Keyboard & Arrow Navigation
  const currentInspectIdx = inspectPlayer
    ? filteredPlayers.findIndex((p) => p.id === inspectPlayer.id)
    : -1;

  const handlePrevInspectPlayer = () => {
    if (currentInspectIdx > 0) {
      setInspectPlayer(filteredPlayers[currentInspectIdx - 1]);
    }
  };

  const handleNextInspectPlayer = () => {
    if (currentInspectIdx >= 0 && currentInspectIdx < filteredPlayers.length - 1) {
      setInspectPlayer(filteredPlayers[currentInspectIdx + 1]);
    }
  };

  useEffect(() => {
    if (!inspectPlayer) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setInspectPlayer(null);
      } else if (e.key === "ArrowRight") {
        if (currentInspectIdx >= 0 && currentInspectIdx < filteredPlayers.length - 1) {
          setInspectPlayer(filteredPlayers[currentInspectIdx + 1]);
        }
      } else if (e.key === "ArrowLeft") {
        if (currentInspectIdx > 0) {
          setInspectPlayer(filteredPlayers[currentInspectIdx - 1]);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [inspectPlayer, currentInspectIdx, filteredPlayers]);

  // Official Cards Tab State & Filtering
  const [cardSearchQuery, setCardSearchQuery] = useState("");
  const [selectedCardPlayer, setSelectedCardPlayer] = useState(null);

  const approvedPlayers = useMemo(() => {
    return players.filter((p) => (p.paymentStatus || "").toLowerCase() === "approved");
  }, [players]);

  const filteredCardPlayers = useMemo(() => {
    const q = cardSearchQuery.trim().toLowerCase();
    if (!q) return approvedPlayers;
    return approvedPlayers.filter((p) => {
      const name = (p.name || "").toLowerCase();
      const id = String(p.displayId || p.id || "").toLowerCase();
      const reg = String(p.regNumber || "").toLowerCase();
      const phone = (p.phone || "").toLowerCase();
      const ward = (p.ward || "").toLowerCase();
      const spec = (p.speciality || "").toLowerCase();
      return (
        name.includes(q) ||
        id.includes(q) ||
        reg.includes(q) ||
        phone.includes(q) ||
        ward.includes(q) ||
        spec.includes(q)
      );
    });
  }, [approvedPlayers, cardSearchQuery]);

  const handleShareCard = async (player) => {
    const pId = player.displayId || player.id;
    const assignedTeam = teams.find((t) => t.id === player.teamId);
    const teamLine = assignedTeam ? `\nDrafted Franchise: ${assignedTeam.name}` : "";
    const bidLine = (player.soldPrice && Number(player.soldPrice) > 0) ? `\nAuction Bid: ${Number(player.soldPrice).toLocaleString("en-IN")}` : "";
    const shareText = `🏏 Official GPL Season 4 Player Registration Card\nName: ${player.name}\nPlayer ID: #${pId}\nRole: ${player.speciality || 'Cricket Player'}\nWard: ${player.ward || 'Ward 51'}${teamLine}${bidLine}\nStatus: VERIFIED & REGISTERED\nRadhe Radhe Chashak • Goregaon Premier League`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `GPL4 Card - ${player.name} (#${pId})`,
          text: shareText,
          url: window.location.origin
        });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, "_blank");
  };

  const tabItems = [
    { id: "players", label: `Players (${players.length})`, icon: Users },
    { id: "cards", label: `Approved Cards / Templates (${approvedPlayers.length})`, icon: CreditCard },
    { id: "teams", label: `Teams (${teams.length})`, icon: Trophy },
    { id: "sizing", label: "Kit Sizing", icon: Shirt },
    { id: "settings", label: "Instagram & Settings", icon: InstagramIcon },
    { id: "rules", label: "Rules", icon: FileText },
    { id: "faqs", label: "FAQs", icon: HelpCircle },
    { id: "awards", label: "Features & Awards", icon: Award },
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans">
      
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl text-white text-xs font-bold shadow-2xl flex items-center gap-2 animate-slideUp ${
          toast.type === "error" ? "bg-red-600" : "bg-emerald-600"
        }`}>
          {toast.type === "error" ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Top Header - GPL Royal Navy Theme with Responsive Mobile Hamburger */}
      <header className="bg-[#081a36] text-white sticky top-0 z-40 shadow-md border-b border-white/10">
        <div className="max-w-[1550px] mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
          
          {/* Brand Logo & Title */}
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            <div className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center drop-shadow-md">
              <img
                src="/images/gpl-logo.png"
                alt="GPL Logo"
                className="max-h-full max-w-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h1 className="text-sm sm:text-lg font-bold text-white tracking-tight truncate max-w-[140px] sm:max-w-none">
                  GPL Console
                </h1>
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] sm:text-[11px] font-mono font-bold border border-emerald-500/30">
                  LIVE
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden md:block">
                Radhe Radhe Chashak • Sandeep Jadhav (Founder, Radhe Radhe Foundation) 
              </p>
            </div>
          </div>

          {/* Desktop Top Action Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
            >
              <span>View Site</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            <a
              href="/api/admin/export"
              download
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0041b9] hover:bg-[#003399] text-white text-xs font-semibold shadow-sm transition-all active:scale-98 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </a>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-300 hover:text-red-200 text-xs font-semibold border border-red-500/20 transition-colors cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>

          {/* Mobile Hamburger Button */}
          <div className="flex md:hidden items-center gap-2">
            <a
              href="/api/admin/export"
              download
              className="p-2 rounded-lg bg-[#0041b9] text-white text-xs cursor-pointer"
              title="Export CSV"
            >
              <Download className="w-4 h-4" />
            </a>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              aria-label="Toggle Admin Navigation"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

        </div>

        {/* Mobile Dropdown Drawer Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#0a1f42] border-t border-white/10 px-4 py-4 space-y-3 shadow-2xl animate-fadeIn">
            
            {/* Quick Tab Switcher inside Hamburger */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block px-2 mb-1">
                Navigation Tabs
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {tabItems.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => {
                        setActiveTab(tab.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${
                        activeTab === tab.id
                          ? "bg-[#0041b9] text-white shadow-sm"
                          : "bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Action Links */}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <Link
                href="/"
                target="_blank"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 text-white text-xs font-semibold"
              >
                <span className="flex items-center gap-2">
                  <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
                  <span>View Public Website</span>
                </span>
                <span className="text-[10px] text-slate-300">Live Portal ↗</span>
              </Link>

              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold transition-colors shadow-sm cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout Admin Console</span>
              </button>
            </div>

          </div>
        )}
      </header>

      {/* Main Container */}
      <main className="max-w-[1550px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-6 sm:space-y-8">
        
        {/* KPI Tiles Container: Responsive 2-col on Mobile, 6-col on Desktop */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
            
            <div
              onClick={() => { setActiveTab("players"); setStatusFilter("ALL"); setRoleFilter("ALL"); setTeamFilter("ALL"); }}
              className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs cursor-pointer hover:border-blue-400 hover:shadow-md transition-all active:scale-[0.98]"
              title="Click to view All Players"
            >
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5 sm:mb-1">
                Total Registered
              </span>
              <div className="flex items-baseline gap-1">
                <span className="text-xl sm:text-3xl font-extrabold text-[#081a36]">
                  {stats.totalRegistered}
                </span>
                <span className="text-[10px] sm:text-xs text-slate-400 font-mono">/ {stats.maxCapacity}</span>
              </div>
              <span className="text-[10px] sm:text-[11px] text-blue-600 font-semibold block mt-0.5 sm:mt-1 truncate">
                {stats.remainingSlots} slots left
              </span>
            </div>

            <div
              onClick={() => setActiveTab("cards")}
              className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-emerald-200/80 shadow-xs cursor-pointer hover:border-emerald-500 hover:shadow-md transition-all active:scale-[0.98]"
              title="Click to view Approved Player Cards & Templates"
            >
              <div className="flex items-center justify-between mb-0.5 sm:mb-1">
                <span className="text-[10px] sm:text-[11px] font-bold text-emerald-600 uppercase tracking-wider block">
                  Approved
                </span>
                <CreditCard className="w-4 h-4 text-emerald-600" />
              </div>
              <span className="text-xl sm:text-3xl font-extrabold text-emerald-700">
                {stats.approved}
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-500 block mt-0.5 sm:mt-1 truncate">View Cards &amp; Templates 🪪</span>
            </div>

            <div
              onClick={() => { setActiveTab("players"); setStatusFilter("Pending"); }}
              className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-amber-200/80 shadow-xs cursor-pointer hover:border-amber-500 hover:shadow-md transition-all active:scale-[0.98]"
              title="Click to filter Pending Players"
            >
              <span className="text-[10px] sm:text-[11px] font-bold text-amber-600 uppercase tracking-wider block mb-0.5 sm:mb-1">
                Pending Review
              </span>
              <span className="text-xl sm:text-3xl font-extrabold text-amber-700">
                {stats.pending}
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-500 block mt-0.5 sm:mt-1 truncate">Needs verification 🔍</span>
            </div>

            <div
              onClick={() => { setActiveTab("players"); setStatusFilter("Rejected"); }}
              className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-red-200/80 shadow-xs cursor-pointer hover:border-red-500 hover:shadow-md transition-all active:scale-[0.98]"
              title="Click to filter Rejected Players"
            >
              <span className="text-[10px] sm:text-[11px] font-bold text-red-600 uppercase tracking-wider block mb-0.5 sm:mb-1">
                Rejected
              </span>
              <span className="text-xl sm:text-3xl font-extrabold text-red-700">
                {stats.rejected}
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-500 block mt-0.5 sm:mt-1 truncate">Non-eligible</span>
            </div>

            <div
              onClick={() => setActiveTab("teams")}
              className="bg-white p-3.5 sm:p-5 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs cursor-pointer hover:border-blue-400 hover:shadow-md transition-all active:scale-[0.98]"
              title="Click to view Franchises & Teams"
            >
              <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5 sm:mb-1">
                Franchises
              </span>
              <span className="text-xl sm:text-3xl font-extrabold text-[#081a36]">
                {teams.length}
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-500 block mt-0.5 sm:mt-1 truncate">Teams active 🏆</span>
            </div>

          </div>
        )}

        {/* Navigation Tabs (Smooth Horizontal Scroll on Mobile) */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 border-b border-slate-200 no-scrollbar select-none">
          {tabItems.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 whitespace-nowrap transition-all shrink-0 ${
                  activeTab === tab.id
                    ? "bg-[#0041b9] text-white shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: PLAYER REGISTRATIONS (Table on Desktop / Cards on Mobile) */}
        {/* ========================================================================= */}
        {activeTab === "players" && (
          <div className="space-y-4 sm:space-y-6">
            
            {/* Search & Filters */}
            <div className="bg-white p-3 sm:p-4 rounded-xl sm:rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3">
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search player, phone, ID, UTR..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0041b9]"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:flex-wrap gap-2 w-full sm:w-auto">
                {/* Status Filter */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="Approved">Approved</option>
                  <option value="Pending">Pending</option>
                  <option value="Rejected">Rejected</option>
                </select>

                {/* Ward Filter */}
                <select
                  value={wardFilter}
                  onChange={(e) => setWardFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">All Wards</option>
                  <option value="Ward 51">Ward 51</option>
                  <option value="Ward 54">Ward 54</option>
                  <option value="Other Ward">Other Ward</option>
                </select>

                {/* Role / Speciality Filter */}
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">All Roles</option>
                  <option value="batsman">Batsmen</option>
                  <option value="bowler">Bowlers</option>
                  <option value="all-rounder">All-Rounders</option>
                  <option value="Wicketkeeper">Wicketkeepers</option>
                </select>

                {/* Team Assignment Filter */}
                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">All Teams</option>
                  <option value="UNASSIGNED">Unassigned (Auction Pool)</option>
                  <option value="ASSIGNED">Assigned to Any Team</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>

                {/* Export Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((prev) => !prev)}
                    className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-[#0041b9] hover:bg-blue-100 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export ▾</span>
                  </button>
                  {exportMenuOpen && (
                    <div
                      className="absolute right-0 mt-1 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-40 text-xs space-y-0.5"
                      onClick={() => setExportMenuOpen(false)}
                    >
                      <a
                        href="/api/admin/export?filter=all"
                        className="block px-3.5 py-2 text-slate-700 hover:bg-slate-50 font-semibold"
                      >
                        📄 Export All Registrations (CSV)
                      </a>
                      <a
                        href="/api/admin/export?filter=approved"
                        className="block px-3.5 py-2 text-emerald-700 hover:bg-emerald-50 font-semibold"
                      >
                        ⚡ Export Auction Pool (Approved)
                      </a>
                      <a
                        href="/api/admin/export?filter=sizing"
                        className="block px-3.5 py-2 text-purple-700 hover:bg-purple-50 font-semibold"
                      >
                        👕 Export Kit Sizing Sheet
                      </a>
                    </div>
                  )}
                </div>

                <button
                  onClick={loadAllData}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors flex items-center justify-center gap-1 text-xs font-semibold"
                  title="Refresh Data"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="sm:hidden">Refresh</span>
                </button>
              </div>
            </div>

            {/* Mobile Player Cards View (< lg) */}
            <div className="block lg:hidden space-y-3">
              {filteredPlayers.length > 0 ? (
                filteredPlayers.map((player, idx) => (
                  <div
                    key={player.id || idx}
                    className="bg-white rounded-xl sm:rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                  >
                    {/* Top Row: Checkbox, Name, Reg ID & Status */}
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(player.id)}
                          onChange={() => handleToggleSelect(player.id)}
                          className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm leading-tight">{player.name}</h3>
                          <span className="text-xs font-mono font-bold text-blue-600 block mt-0.5">
                            #{player.regNumber || (player.id ? player.id.replace(/\D/g, "") : "")}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                          player.paymentStatus === "Approved"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : player.paymentStatus === "Rejected"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          player.paymentStatus === "Approved"
                            ? "bg-emerald-500"
                            : player.paymentStatus === "Rejected"
                            ? "bg-red-500"
                            : "bg-amber-500"
                        }`} />
                        <span>{player.paymentStatus}</span>
                      </span>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Phone</span>
                        <a href={`tel:${player.phone}`} className="font-semibold text-blue-600 block">
                          {player.phone}
                        </a>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Ward, Role &amp; Age</span>
                        <span className="font-semibold text-slate-800 text-[11px] block leading-snug break-words">
                          {player.age ? `${player.age}y` : (player.dob && !isNaN(new Date(player.dob).getFullYear()) ? `${Math.max(10, Math.min(80, new Date().getFullYear() - new Date(player.dob).getFullYear()))}y` : "—")} • {player.ward} • {player.speciality}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Kit Sizing</span>
                        <span className="font-mono font-bold text-slate-700 text-[11px]">
                          T: {player.tshirtSize} | P: {player.trackSize}
                        </span>
                      </div>
                    </div>

                    {/* Documents Lightbox Row (Aadhaar Front, Back & Instagram Follow Proof) */}
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setFullScreenImage({ url: player.aadhaarFrontUrl, title: `Aadhaar Front - ${player.name}` })}
                        className="py-1.5 px-1.5 rounded-lg bg-blue-50 text-[#0041b9] text-[11px] font-semibold border border-blue-100 hover:bg-blue-100 flex items-center justify-center gap-1 transition-colors min-w-0 cursor-pointer"
                      >
                        <FileCheck className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Aadhaar F</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFullScreenImage({ url: player.aadhaarBackUrl, title: `Aadhaar Back - ${player.name}` })}
                        className="py-1.5 px-1.5 rounded-lg bg-blue-50 text-[#0041b9] text-[11px] font-semibold border border-blue-100 hover:bg-blue-100 flex items-center justify-center gap-1 transition-colors min-w-0 cursor-pointer"
                      >
                        <FileCheck className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Aadhaar B</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setFullScreenImage({ url: player.paymentProofUrl, title: `Instagram Follow Proof - ${player.name}` })}
                        className="py-1.5 px-1.5 rounded-lg bg-pink-50 text-pink-700 text-[11px] font-semibold border border-pink-100 hover:bg-pink-100 flex items-center justify-center gap-1 transition-colors min-w-0 cursor-pointer"
                      >
                        <InstagramIcon className="w-3.5 h-3.5 shrink-0 text-pink-500" />
                        <span className="truncate">IG Proof</span>
                      </button>
                    </div>

                    {/* Team Selector */}
                    <div>
                      {player.paymentStatus === "Rejected" ? (
                        <div className="w-full px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-semibold flex items-center justify-between">
                          <span>Cannot Assign</span>
                          <span className="text-[10px] font-bold uppercase bg-red-200/60 px-1.5 py-0.5 rounded">Rejected</span>
                        </div>
                      ) : player.paymentStatus !== "Approved" ? (
                        <div className="w-full px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-xs font-semibold flex items-center justify-between">
                          <span>Approve to Assign</span>
                          <span className="text-[10px] font-bold uppercase bg-amber-200/60 px-1.5 py-0.5 rounded">Pending</span>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <select
                            value={player.teamId || ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) {
                                handleAssignTeam(player.id, "", 0);
                              } else {
                                setAuctionDraftModal({
                                  player,
                                  teamId: val,
                                  soldPrice: player.soldPrice || 100000
                                });
                              }
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                          >
                            <option value="">— Unassigned (Auction Pool) —</option>
                            {teams.map((t, tIdx) => {
                              const tCount = players.filter((pl) => pl.teamId === t.id).length;
                              const tLimit = getSquadLimit(t);
                              return (
                                <option key={t.id || tIdx} value={t.id}>
                                  {t.name} ({t.shortCode}) [{tCount}/{tLimit !== null ? tLimit : "∞"}]
                                </option>
                              );
                            })}
                          </select>
                          {player.teamId && (
                            <div className="flex items-center justify-between px-2 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px]">
                              <span className="text-slate-600 font-medium">Sold Price:</span>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-emerald-800">
                                  {Number(player.soldPrice || 0).toLocaleString("en-IN")}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditPriceModal({ player, soldPrice: player.soldPrice || 0 })}
                                  className="text-blue-600 hover:text-blue-800 p-0.5"
                                  title="Edit Auction Sold Price"
                                >
                                  <Edit className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      {player.paymentStatus !== "Approved" && (
                        <button
                          onClick={() => handleUpdateStatus(player.id, "Approved")}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs"
                        >
                          Approve
                        </button>
                      )}

                      {player.paymentStatus !== "Rejected" && (
                        <button
                          onClick={() => promptRejectPlayer(player)}
                          className="flex-1 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                        >
                          Reject
                        </button>
                      )}

                      {player.paymentStatus === "Approved" && (
                        <button
                          onClick={() => setSelectedCardPlayer(player)}
                          className="p-1.5 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 transition-colors cursor-pointer"
                          title="View Official Tournament Card"
                        >
                          <CreditCard className="w-4 h-4 text-amber-600" />
                        </button>
                      )}

                      <button
                        onClick={() => setEditPlayer(player)}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                        title="Edit Player"
                      >
                        <Edit className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => setInspectPlayer(player)}
                        className="p-1.5 rounded-lg bg-blue-50 text-[#0041b9] hover:bg-blue-100 cursor-pointer"
                        title="Inspect Player"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDeletePlayer(player.id)}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                        title="Delete Player"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                  </div>
                ))
              ) : (
                <div className="bg-white p-8 text-center rounded-2xl border border-slate-200 text-slate-500 text-xs">
                  No registrations found matching your filters.
                </div>
              )}
            </div>

            {/* Desktop Full Data Table (>= lg) */}
            <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase text-[11px] font-bold tracking-wider">
                    <tr>
                      <th className="py-4 px-3 w-10 text-center">
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={handleToggleSelectAll}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          title={allFilteredSelected ? "Deselect All" : "Select All"}
                        />
                      </th>
                      <th className="py-4 px-4">Player</th>
                      <th className="py-4 px-3 text-center">Age</th>
                      <th className="py-4 px-4">Role &amp; Ward</th>
                      <th className="py-4 px-4">Kit Size</th>
                      <th className="py-4 px-4">Documents</th>
                      <th className="py-4 px-4">Status</th>
                      <th className="py-4 px-4">Assigned Team</th>
                      <th className="py-4 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPlayers.length > 0 ? (
                      filteredPlayers.map((player) => {
                        const isSelected = selectedIds.includes(player.id);
                        return (
                          <tr key={player.id} className={`hover:bg-slate-50/70 transition-colors ${isSelected ? "bg-blue-50/40" : ""}`}>
                            <td className="py-4 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleSelect(player.id)}
                                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0041b9] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden border border-blue-200">
                                  {player.photoUrl && !player.photoUrl.includes('placeholder') ? (
                                    <img src={player.photoUrl} alt={player.name} loading="lazy" className="w-full h-full object-cover" />
                                  ) : (
                                    player.name[0]
                                  )}
                                </div>
                                <div>
                                  <div className="font-bold text-slate-900 text-sm">{player.name}</div>
                                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                    <span className="font-mono text-blue-600 font-bold">#{player.regNumber || (player.id ? player.id.replace(/\D/g, "") : "")}</span>
                                    <span>•</span>
                                    <a href={`tel:${player.phone}`} className="hover:underline">{player.phone}</a>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-3 text-center">
                              <span className="px-2 py-1 rounded-md bg-slate-100 font-mono font-bold text-xs text-slate-800">
                                {player.age ? `${player.age}y` : (player.dob && !isNaN(new Date(player.dob).getFullYear()) ? `${Math.max(10, Math.min(80, new Date().getFullYear() - new Date(player.dob).getFullYear()))}y` : "—")}
                              </span>
                            </td>
                            <td className="py-4 px-5">
                              <div className="font-semibold text-slate-800">{player.speciality}</div>
                              <div className="text-xs text-slate-500 mt-0.5">{player.ward || "Ward 51"}</div>
                            </td>
                            <td className="py-4 px-5">
                              <span className="px-2.5 py-1 rounded-md bg-slate-100 font-mono font-bold text-xs text-slate-700">
                                {player.tshirtSize} / {player.trackSize}
                              </span>
                            </td>
                            <td className="py-4 px-5">
                              <div className="flex items-center gap-1.5">
                                {player.photoUrl && !player.photoUrl.includes('placeholder') && (
                                  <button
                                    onClick={() => setFullScreenImage({ url: player.photoUrl, title: `Profile Photo - ${player.name}` })}
                                    className="p-1 rounded bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-mono text-[10px] px-1.5 cursor-pointer"
                                    title="Profile Photo"
                                  >
                                    Ph
                                  </button>
                                )}
                                <button
                                  onClick={() => setFullScreenImage({ url: player.aadhaarFrontUrl, title: `Aadhaar Front - ${player.name}` })}
                                  className="p-1 rounded bg-blue-50 text-[#0041b9] hover:bg-blue-100 font-mono text-[10px] px-1.5 cursor-pointer"
                                  title="Aadhaar Front"
                                >
                                  AF
                                </button>
                                <button
                                  onClick={() => setFullScreenImage({ url: player.aadhaarBackUrl, title: `Aadhaar Back - ${player.name}` })}
                                  className="p-1 rounded bg-blue-50 text-[#0041b9] hover:bg-blue-100 font-mono text-[10px] px-1.5 cursor-pointer"
                                  title="Aadhaar Back"
                                >
                                  AB
                                </button>
                                <button
                                  onClick={() => setFullScreenImage({ url: player.paymentProofUrl, title: `Instagram Follow Proof - ${player.name}` })}
                                  className="p-1 rounded bg-pink-50 text-pink-700 hover:bg-pink-100 font-mono text-[10px] px-1.5 cursor-pointer"
                                  title="Instagram Follow Proof"
                                >
                                  IG
                                </button>
                              </div>
                            </td>
                            <td className="py-4 px-5">
                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                                  player.paymentStatus === "Approved"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : player.paymentStatus === "Rejected"
                                    ? "bg-red-50 text-red-700 border border-red-200"
                                    : "bg-amber-50 text-amber-700 border border-amber-200"
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${
                                  player.paymentStatus === "Approved"
                                    ? "bg-emerald-500"
                                    : player.paymentStatus === "Rejected"
                                    ? "bg-red-500"
                                    : "bg-amber-500"
                                }`} />
                                <span>{player.paymentStatus}</span>
                              </span>
                            </td>
                            <td className="py-4 px-5">
                              {player.paymentStatus === "Rejected" ? (
                                <div
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 text-xs font-semibold"
                                  title="Rejected players cannot be assigned to any team"
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                                  <span>Cannot Assign (Rejected)</span>
                                </div>
                              ) : player.paymentStatus !== "Approved" ? (
                                <div
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-xs font-semibold"
                                  title="Only approved players can be assigned to a team"
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                  <span>Approve to Assign</span>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <select
                                    value={player.teamId || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (!val) {
                                        handleAssignTeam(player.id, "", 0);
                                      } else {
                                        setAuctionDraftModal({
                                          player,
                                          teamId: val,
                                          soldPrice: player.soldPrice || 100000
                                        });
                                      }
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-[#0041b9] shadow-xs"
                                  >
                                    <option value="">— Unassigned (Auction Pool) —</option>
                                    {teams.map((t, tIdx) => {
                                      const tCount = players.filter((pl) => pl.teamId === t.id).length;
                                      const tLimit = getSquadLimit(t);
                                      return (
                                        <option key={t.id || tIdx} value={t.id}>
                                          {t.name} ({tCount}/{tLimit !== null ? tLimit : "∞"})
                                        </option>
                                      );
                                    })}
                                  </select>
                                  {player.teamId && (
                                    <div className="flex items-center gap-1.5 text-[11px]">
                                      <span className="font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                        {Number(player.soldPrice || 0).toLocaleString("en-IN")}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setEditPriceModal({ player, soldPrice: player.soldPrice || 0 })}
                                        className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer"
                                        title="Edit Sold Price"
                                      >
                                        <Edit className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-4 px-5 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {player.paymentStatus === "Approved" && (
                                  <button
                                    onClick={() => setSelectedCardPlayer(player)}
                                    className="px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition-colors cursor-pointer flex items-center gap-1 font-bold text-xs border border-emerald-200 shadow-2xs"
                                    title="View & Download Official Template / Card"
                                  >
                                    <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>Template</span>
                                  </button>
                                )}
                                {player.paymentStatus !== "Approved" && (
                                  <button
                                    onClick={() => handleUpdateStatus(player.id, "Approved")}
                                    className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                                    title="Approve Player"
                                  >
                                    <Check className="w-4 h-4" />
                                  </button>
                                )}
                                {player.paymentStatus !== "Rejected" && (
                                  <button
                                    onClick={() => promptRejectPlayer(player)}
                                    className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                                    title="Reject Player"
                                  >
                                    <UserX className="w-4 h-4" />
                                  </button>
                                )}
                                <button
                                  onClick={() => setInspectPlayer(player)}
                                  className="p-1.5 rounded-lg bg-blue-50 text-[#0041b9] hover:bg-blue-100 cursor-pointer"
                                  title="Inspect Documents"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => setEditPlayer(player)}
                                  className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                                  title="Edit Player"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleDeletePlayer(player.id)}
                                  className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                                  title="Delete Registration"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          No player registrations found matching your query.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB: OFFICIAL APPROVED PLAYER CARDS & PASS TEMPLATES */}
        {/* ========================================================================= */}
        {activeTab === "cards" && (
          <div className="space-y-4 sm:space-y-6">
            
            {/* Cards Header & Search Bar */}
            <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-bold text-[#081a36]">
                      Official Player Cards &amp; Templates
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      {approvedPlayers.length} Approved
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    All approved player cards stored for official verification, high-res pass generation, and direct sharing.
                  </p>
                </div>

                <div className="text-xs font-semibold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                  Showing <strong className="text-slate-900">{filteredCardPlayers.length}</strong> of {approvedPlayers.length} cards
                </div>
              </div>

              {/* Search Filter by Player ID, Name, Phone, Ward */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search player by name, Player ID (e.g. 1006), mobile phone, or ward..."
                  value={cardSearchQuery}
                  onChange={(e) => setCardSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0041b9] bg-slate-50/50"
                />
                {cardSearchQuery && (
                  <button
                    onClick={() => setCardSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Cards Grid */}
            {filteredCardPlayers.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredCardPlayers.map((player) => {
                  const pId = player.displayId || player.id;
                  const assignedTeam = teams.find((t) => t.id === player.teamId);

                  return (
                    <div
                      key={player.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group relative overflow-hidden"
                    >
                      {/* Top Badges */}
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                        <span className="font-mono font-black text-xs px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-300">
                          #{pId}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>REGISTERED</span>
                        </span>
                      </div>

                      {/* Player Profile Details */}
                      <div className="py-3 flex items-start gap-3">
                        <div className="w-14 h-14 rounded-xl bg-slate-100 border-2 border-amber-400 overflow-hidden shrink-0 shadow-xs flex items-center justify-center">
                          {player.photoUrl && !player.photoUrl.includes("placeholder") ? (
                            <img
                              src={player.photoUrl}
                              alt={player.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-slate-200 text-slate-700 font-black text-xl flex items-center justify-center">
                              {player.name?.[0] || "P"}
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className="font-black text-sm text-slate-900 truncate leading-tight group-hover:text-[#0041b9] transition-colors">
                            {player.name}
                          </h4>
                          <div className="text-xs text-amber-800 font-bold truncate mt-0.5">
                            {player.speciality || "Cricket Player"}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                            {player.ward || "Ward 51"} • Kit: {player.tshirtSize}/{player.trackSize}
                          </div>
                          {assignedTeam ? (
                            <div className="text-[10px] font-bold text-blue-700 mt-1 flex items-center gap-1">
                              <Trophy className="w-3 h-3 text-amber-500" />
                              <span className="truncate">{assignedTeam.name}</span>
                            </div>
                          ) : (
                            <div className="text-[10px] font-semibold text-slate-400 mt-1">
                              Auction Pool (Unassigned)
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons: View/Download & Share */}
                      <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedCardPlayer(player)}
                          className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 shadow-xs cursor-pointer"
                          title="View & Download Official Card"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                          <span>View Card</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShareCard(player)}
                          className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-all border border-slate-200 active:scale-95 cursor-pointer"
                          title="Share Player Card"
                        >
                          <Share2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Share</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-16 px-4 rounded-3xl bg-white border border-dashed border-slate-300 space-y-3 shadow-xs">
                <CreditCard className="w-12 h-12 text-slate-300 mx-auto" />
                <h4 className="font-bold text-base text-slate-900">
                  {cardSearchQuery ? "No matching approved player cards" : "No approved players yet"}
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {cardSearchQuery
                    ? `No cards matched "${cardSearchQuery}". Try searching by player name, ID (e.g. 1006), or clear the search.`
                    : "Once you approve players in the Players tab, their official registration card templates will appear here ready to view, download, and share."}
                </p>
                {cardSearchQuery && (
                  <button
                    onClick={() => setCardSearchQuery("")}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear Search Filter</span>
                  </button>
                )}
              </div>
            )}

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: FRANCHISES & SQUADS */}
        {/* ========================================================================= */}
        {activeTab === "teams" && (
          <div className="space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#081a36]">Tournament Teams &amp; Squads</h2>
                <p className="text-xs text-slate-500">Manage {teams.length} tournament teams, owners, captains, dynamic squad limits, and auction allocations</p>
              </div>
              <button
                onClick={() => setEditTeam({
                  name: "",
                  shortCode: "",
                  owner: "",
                  captain: "",
                  logo: "",
                  themeColor: "#0041b9",
                  initialPurse: settings.defaultTeamPurse || 10000000,
                  maxPlayers: null
                })}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0041b9] hover:bg-[#003399] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Team</span>
              </button>
            </div>

            {/* Global Dynamic Team Limit Policy Control Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-[#081a36] uppercase tracking-wider">
                    Global Squad Size Setting
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    settings.dynamicTeamSize
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-blue-50 text-[#0041b9] border-blue-200"
                  }`}>
                    {settings.dynamicTeamSize
                      ? "Dynamic / Unlimited (No Fixed Cap)"
                      : `Default: ${settings.defaultTeamMaxPlayers || 15} Players / Team`}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Set a global default player limit (default 15) or switch all default teams to Dynamic (unlimited). You can still increase or customize any team individually below using <strong>+1</strong> or <strong>Edit</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
                  <button
                    type="button"
                    disabled={savingSquadPolicy}
                    onClick={() => handleSaveGlobalSquadPolicy(false, settings.defaultTeamMaxPlayers || 15)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      !settings.dynamicTeamSize
                        ? "bg-white text-[#081a36] shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Fixed Default
                  </button>
                  <button
                    type="button"
                    disabled={savingSquadPolicy}
                    onClick={() => handleSaveGlobalSquadPolicy(true, settings.defaultTeamMaxPlayers || 15)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      settings.dynamicTeamSize
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    ∞ Dynamic (No Limit)
                  </button>
                </div>

                {!settings.dynamicTeamSize && (
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => setDraftDefaultTeamMax((prev) => Math.max(1, (parseInt(prev, 10) || 15) - 1))}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={draftDefaultTeamMax}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === "") {
                          setDraftDefaultTeamMax("");
                        } else {
                          const parsed = parseInt(raw, 10);
                          if (!isNaN(parsed)) setDraftDefaultTeamMax(Math.min(500, Math.max(1, parsed)));
                        }
                      }}
                      onBlur={() => {
                        if (draftDefaultTeamMax === "" || Number(draftDefaultTeamMax) < 1) {
                          setDraftDefaultTeamMax(settings.defaultTeamMaxPlayers || 15);
                        }
                      }}
                      className="w-12 text-center font-mono font-bold text-xs text-slate-900 bg-transparent outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftDefaultTeamMax((prev) => Math.min(500, (parseInt(prev, 10) || 15) + 1))}
                      className="w-7 h-7 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      disabled={savingSquadPolicy}
                      onClick={() => handleSaveGlobalSquadPolicy(false, draftDefaultTeamMax || settings.defaultTeamMaxPlayers || 15)}
                      className={`px-2.5 py-1.5 rounded-lg text-white text-[11px] font-bold cursor-pointer disabled:opacity-60 ${
                        Number(draftDefaultTeamMax) !== Number(settings.defaultTeamMaxPlayers || 15)
                          ? "bg-amber-600 hover:bg-amber-700 animate-pulse"
                          : "bg-[#0041b9] hover:bg-[#003399]"
                      }`}
                    >
                      {savingSquadPolicy ? "Saving..." : "Apply"}
                    </button>
                  </div>
                )}

                {teams.some((t) => t.maxPlayers !== null && t.maxPlayers !== undefined) && (
                  <button
                    type="button"
                    disabled={savingSquadPolicy}
                    onClick={handleResetAllTeamLimits}
                    className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold border border-slate-200 cursor-pointer"
                    title="Clear custom per-team overrides so all teams follow the global default setting"
                  >
                    Reset Custom Teams
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {teams.map((team) => {
                const assignedCount = players.filter((p) => p.teamId === team.id).length;
                const teamLimit = getSquadLimit(team);
                const isCustomLimit = team.maxPlayers === 0 || (typeof team.maxPlayers === "number" && team.maxPlayers > 0);
                return (
                  <div
                    key={team.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4 flex flex-col justify-between relative overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 p-1.5 shrink-0 flex items-center justify-center">
                          {team.logo ? (
                            <img
                              src={team.logo}
                              alt={team.name}
                              className="max-h-full max-w-full object-contain"
                              onError={(e) => {
                                if (e.target.src.includes("-v2.png")) {
                                  e.target.src = e.target.src.replace("-v2.png", ".png");
                                }
                              }}
                            />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-slate-900 text-sm leading-tight truncate">{team.name}</h3>
                          <span className="text-xs font-mono font-bold text-[#0041b9]">Code: {team.shortCode}</span>
                        </div>
                      </div>
                      <div
                        className="w-4 h-4 rounded-full border border-black/10 shrink-0 shadow-xs"
                        style={{ backgroundColor: team.themeColor || "#0041b9" }}
                        title={`Theme Color: ${team.themeColor || "#0041b9"}`}
                      />
                    </div>

                    <div
                      onClick={() => setViewSquadTeam(team)}
                      className="space-y-1 text-xs bg-slate-50 hover:bg-slate-100 p-3 rounded-xl border border-slate-100 cursor-pointer transition-colors"
                      title="Click to view assigned team players"
                    >
                      <div className="flex justify-between">
                        <span className="text-slate-400">Owner:</span>
                        <span className="font-bold text-slate-700">{team.owner || "N/A"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Captain:</span>
                        <span className="font-bold text-slate-700">{team.captain || "N/A"}</span>
                      </div>
                      <div className="flex justify-between items-center pt-1 border-t border-slate-200 gap-2">
                        <span className="text-slate-400">
                          Squad{" "}
                          <span className="text-[10px] font-semibold">
                            ({team.maxPlayers === 0 ? "∞ Unlimited" : isCustomLimit ? "Custom" : settings.dynamicTeamSize ? "∞ Dynamic" : "Default"})
                          </span>
                          :
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className={`font-mono font-bold ${
                            teamLimit !== null && assignedCount >= teamLimit ? "text-amber-600" : "text-[#0041b9]"
                          }`}>
                            {teamLimit !== null ? `${assignedCount} / ${teamLimit} Players` : `${assignedCount} / ∞ Dynamic`}
                          </span>
                          {teamLimit !== null && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleQuickUpdateTeamLimit(team.id, teamLimit + 1);
                              }}
                              className="px-1.5 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-[#0041b9] text-[10px] font-black cursor-pointer transition-colors"
                              title={`Increase max players for ${team.name} to ${teamLimit + 1}`}
                            >
                              +1
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex justify-between text-[11px] pt-1 border-t border-slate-200">
                        <span className="text-slate-400">Total Purse:</span>
                        <span className="font-mono font-bold text-slate-700">
                          {(team.initialPurse || 10000000).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Spent:</span>
                        <span className="font-mono font-bold text-amber-700">
                          {(team.spentPurse || 0).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-slate-400">Remaining:</span>
                        <span className="font-mono font-extrabold text-emerald-700">
                          {(team.remainingPurse !== undefined ? team.remainingPurse : Math.max(0, (team.initialPurse || 10000000) - (team.spentPurse || 0))).toLocaleString("en-IN")}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setViewSquadTeam(team)}
                        className="flex-1 py-2 px-3 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#0041b9] text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>View Players ({players.filter((p) => p.teamId === team.id).length})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditTeam(team)}
                        className="py-2 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTeam(team.id)}
                        className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
                        title="Delete Team"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                  </div>
                );
              })}
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: VENDOR KIT SIZING MATRIX (SOLD PLAYERS ONLY & TEAM-WISE) */}
        {/* ========================================================================= */}
        {activeTab === "sizing" && (() => {
          const soldPlayers = (players || []).filter((p) => p.teamId && p.teamId !== "unassign" && p.teamId !== "");
          const filteredTeams = sizingTeamFilter === "ALL"
            ? teams
            : teams.filter((t) => t.id === sizingTeamFilter || t.name === sizingTeamFilter);

          return (
            <div className="space-y-4 sm:space-y-6">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-bold text-[#081a36]">Vendor Apparel &amp; Kit Orders</h2>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                      Sold Players Only ({soldPlayers.length})
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Live breakdown of uniform sizes for drafted players, organized overall and team-by-team
                  </p>
                </div>
                <a
                  href="/api/admin/export?filter=sizing"
                  download
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#0041b9] hover:bg-[#003494] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Team-Wise Kit CSV</span>
                </a>
              </div>

              {/* Team Selector Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSizingTeamFilter("ALL")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    sizingTeamFilter === "ALL"
                      ? "bg-[#081a36] text-white shadow-xs"
                      : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  All Teams ({soldPlayers.length})
                </button>
                {teams.map((t) => {
                  const count = soldPlayers.filter((p) => p.teamId === t.id || p.teamId === t.name).length;
                  const isSelected = sizingTeamFilter === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSizingTeamFilter(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                        isSelected
                          ? "bg-[#0041b9] text-white shadow-xs"
                          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <span>{t.shortCode || t.name}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${isSelected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500 font-mono"}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Overall Sizing Summary */}
              {sizing && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  {/* T-Shirt Breakdown */}
                  <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-[#081a36] uppercase tracking-wider">
                        Overall T-Shirt Sizes (Sold Players)
                      </h3>
                      <span className="font-mono text-xs font-bold text-slate-500">{soldPlayers.length} Total</span>
                    </div>
                    {Object.keys(sizing.tshirts || {}).length === 0 ? (
                      <p className="text-xs text-slate-400 py-3 text-center">No sold players yet</p>
                    ) : (
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-500 uppercase font-bold">
                          <tr>
                            <th className="py-2.5 px-3">Size</th>
                            <th className="py-2.5 px-3 text-right">Quantity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {Object.entries(sizing.tshirts || {}).map(([size, count]) => (
                            <tr key={size}>
                              <td className="py-2 px-3 font-bold text-slate-800">{size}</td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-blue-600">{count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Track Pant Breakdown */}
                  <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-[#081a36] uppercase tracking-wider">
                        Overall Track Pant Sizes (Sold Players)
                      </h3>
                      <span className="font-mono text-xs font-bold text-slate-500">{soldPlayers.length} Total</span>
                    </div>
                    {Object.keys(sizing.tracks || {}).length === 0 ? (
                      <p className="text-xs text-slate-400 py-3 text-center">No sold players yet</p>
                    ) : (
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-500 uppercase font-bold">
                          <tr>
                            <th className="py-2.5 px-3">Waist Size</th>
                            <th className="py-2.5 px-3 text-right">Quantity</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {Object.entries(sizing.tracks || {}).map(([size, count]) => (
                            <tr key={size}>
                              <td className="py-2 px-3 font-bold text-slate-800">{size}&quot;</td>
                              <td className="py-2 px-3 text-right font-mono font-bold text-blue-600">{count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* Team-Wise Sizing Breakdown */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#081a36]">
                    Team-Wise Kit Rosters &amp; Breakdown
                  </h3>
                  <span className="text-xs text-slate-500">
                    Showing {filteredTeams.length} {filteredTeams.length === 1 ? "Team" : "Teams"}
                  </span>
                </div>

                <div className="space-y-4">
                  {filteredTeams.map((team) => {
                    const teamSoldPlayers = soldPlayers.filter(
                      (p) => p.teamId === team.id || p.teamId === team.name
                    );

                    // Team-specific size tallies
                    const teamTshirts = {};
                    const teamTracks = {};
                    teamSoldPlayers.forEach((p) => {
                      const ts = p.tshirtSize || "Not specified";
                      const trk = p.trackSize || "Not specified";
                      teamTshirts[ts] = (teamTshirts[ts] || 0) + 1;
                      teamTracks[trk] = (teamTracks[trk] || 0) + 1;
                    });

                    return (
                      <div
                        key={team.id}
                        className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
                      >
                        {/* Team Header */}
                        <div className="px-4 py-3 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1 overflow-hidden shrink-0 shadow-2xs">
                              <img
                                src={team.logo || "/images/gpl-logo.png"}
                                alt={team.name}
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                  if (e.target.src.includes("-v2.png")) {
                                    e.target.src = e.target.src.replace("-v2.png", ".png");
                                  }
                                }}
                              />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-black text-sm sm:text-base text-slate-900 leading-none">
                                  {team.name}
                                </h4>
                                <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-700 text-[10px] font-mono font-bold">
                                  {team.shortCode}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                Captain: {team.captain || "TBD"} &bull; Owner: {team.owner || "TBD"}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 self-end sm:self-center">
                            {/* Mini T-Shirt Summary */}
                            <div className="flex items-center gap-1 flex-wrap text-[11px]">
                              <span className="text-slate-400 font-semibold text-[10px]">Jerseys:</span>
                              {Object.entries(teamTshirts).length === 0 ? (
                                <span className="text-slate-400 font-mono">-</span>
                              ) : (
                                Object.entries(teamTshirts).map(([s, c]) => (
                                  <span key={s} className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono font-bold text-[10px]">
                                    {s}: {c}
                                  </span>
                                ))
                              )}
                            </div>

                            {/* Mini Track Summary */}
                            <div className="flex items-center gap-1 flex-wrap text-[11px]">
                              <span className="text-slate-400 font-semibold text-[10px]">Tracks:</span>
                              {Object.entries(teamTracks).length === 0 ? (
                                <span className="text-slate-400 font-mono">-</span>
                              ) : (
                                Object.entries(teamTracks).map(([s, c]) => (
                                  <span key={s} className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-mono font-bold text-[10px]">
                                    {s}&quot;: {c}
                                  </span>
                                ))
                              )}
                            </div>

                            <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold whitespace-nowrap">
                              {(() => {
                                const tLimit = getSquadLimit(team);
                                return tLimit !== null
                                  ? `${teamSoldPlayers.length}/${tLimit} Players`
                                  : `${teamSoldPlayers.length} Players (Dynamic)`;
                              })()}
                            </span>
                          </div>
                        </div>

                        {/* Team Players Roster Table */}
                        {teamSoldPlayers.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-400 font-medium">
                            No players have been drafted into {team.name} yet.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                              <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-[11px]">
                                <tr>
                                  <th className="py-2.5 px-4">Player ID</th>
                                  <th className="py-2.5 px-4">Player Name</th>
                                  <th className="py-2.5 px-4">Role</th>
                                  <th className="py-2.5 px-4 text-center">T-Shirt Size</th>
                                  <th className="py-2.5 px-4 text-center">Track Pant Size</th>
                                  <th className="py-2.5 px-4">Ward</th>
                                  <th className="py-2.5 px-4 text-right">Sold Bid</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {teamSoldPlayers.map((player) => (
                                  <tr key={player.id} className="hover:bg-slate-50 transition-colors">
                                    <td className="py-2.5 px-4 font-mono font-bold text-slate-700">
                                      #{player.regNumber || player.id}
                                    </td>
                                    <td className="py-2.5 px-4 font-bold text-slate-900">
                                      {player.name}
                                    </td>
                                    <td className="py-2.5 px-4 text-slate-600">
                                      {player.speciality}
                                    </td>
                                    <td className="py-2.5 px-4 text-center">
                                      <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-bold font-mono text-[11px]">
                                        {player.tshirtSize || "M"}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-4 text-center">
                                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold font-mono text-[11px]">
                                        {player.trackSize || "32"}&quot;
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-4 text-slate-500 font-medium">
                                      {player.ward || "Ward 51"}
                                    </td>
                                    <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-700">
                                      {Number(player.soldPrice || 0).toLocaleString("en-IN")}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* TAB 4: INSTAGRAM & TOURNAMENT SETTINGS */}
        {/* ========================================================================= */}
        {activeTab === "settings" && (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-4 sm:p-8 shadow-xs space-y-6">
            
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="p-1.5 rounded-lg bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white">
                  <InstagramIcon className="w-4 h-4" />
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-[#081a36]">Instagram Page &amp; Tournament Settings</h2>
              </div>
              <p className="text-xs text-slate-500">
                Updating the official Instagram handle below automatically updates the dynamic scan-to-follow QR code across the website and registration flow.
              </p>
            </div>

            {settingsMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>{settingsMsg}</span>
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="space-y-4">
              
              
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Official GPL Instagram Page Username / Handle
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-slate-400 font-bold text-sm">@</span>
                  <input
                    type="text"
                    required
                    placeholder="mi_sandeep_jadhav"
                    value={(settings.instagramUsername || "").replace(/^@/, '')}
                    onChange={(e) => setSettings({ ...settings, instagramUsername: e.target.value.replace(/^@/, '').trim() })}
                    className="w-full pl-8 pr-28 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:ring-2 focus:ring-[#0041b9] outline-none"
                  />
                  <a
                    href={`https://instagram.com/${(settings.instagramUsername || "mi_sandeep_jadhav").replace(/^@/, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="absolute right-2 px-2.5 py-1 rounded-lg bg-pink-100 hover:bg-pink-200 text-pink-700 text-xs font-bold transition-colors flex items-center gap-1"
                  >
                    <span>Test Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Players are required to follow this handle and submit a screenshot proving they follow the page.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registration Deadline / Countdown Target Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={settings.registrationDeadline || "2026-11-28T09:00"}
                  onChange={(e) => setSettings({ ...settings, registrationDeadline: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-sans focus:ring-2 focus:ring-[#0041b9] outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Controls the live countdown timer on the homepage (Days, Hours, Minutes, Seconds remaining for registration).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Admin Notification Email Address
                </label>
                <input
                  type="email"
                  required
                  value={settings.adminEmail || "goregoanpremierleague04@gmail.com"}
                  onChange={(e) => setSettings({ ...settings, adminEmail: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:ring-2 focus:ring-[#0041b9]"
                />
              </div>

              {/* Registration Open/Closed Status Switch */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="block text-xs font-bold text-slate-900">Registration Portal Status</span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {settings.registrationOpen !== false
                      ? "Registration form is currently OPEN and accepting new player registrations."
                      : "Registration form is CLOSED. Public visitors see a 'Registrations Closed' banner."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, registrationOpen: settings.registrationOpen === false ? true : false })}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs ${
                    settings.registrationOpen !== false
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "bg-red-600 hover:bg-red-700 text-white"
                  }`}
                >
                  {settings.registrationOpen !== false ? "🟢 Registrations OPEN" : "🔴 Registrations CLOSED"}
                </button>
              </div>

              {/* Tournament Registration Capacity, Draft Target & Team Purse */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Total Player Registration Capacity
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="5000"
                    required
                    value={settings.maxCapacity !== undefined ? settings.maxCapacity : 200}
                    onChange={(e) => setSettings({ ...settings, maxCapacity: Math.max(1, parseInt(e.target.value, 10) || 200) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:ring-2 focus:ring-[#0041b9]"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Maximum players who can register (Current: {settings.maxCapacity || 200}).
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Total Players for Auction (Draft Target)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="1000"
                    required
                    value={settings.totalDraftPlayers !== undefined ? settings.totalDraftPlayers : 150}
                    onChange={(e) => setSettings({ ...settings, totalDraftPlayers: Math.max(1, parseInt(e.target.value, 10) || 150) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:ring-2 focus:ring-[#0041b9]"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Draft target across teams (Current: {settings.totalDraftPlayers || 150}).
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Default Franchise Auction Purse
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50000"
                    required
                    value={settings.defaultTeamPurse !== undefined ? settings.defaultTeamPurse : 10000000}
                    onChange={(e) => setSettings({ ...settings, defaultTeamPurse: Math.max(0, parseInt(e.target.value, 10) || 10000000) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono font-bold text-slate-900 focus:ring-2 focus:ring-[#0041b9]"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Default auction purse budget (Current: ₹{Number(settings.defaultTeamPurse || 10000000).toLocaleString("en-IN")}).
                  </p>
                </div>
              </div>

              {/* Dynamic Team Squad Size Policy */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                      Team Squad Size &amp; Dynamic Player Limit
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Choose whether teams use a configurable default player limit (default 15) or allow dynamic / unlimited squad sizes. Individual teams can still be increased or overridden in Franchises &amp; Squads.
                    </p>
                  </div>
                  <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shrink-0 self-start">
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, dynamicTeamSize: false })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        !settings.dynamicTeamSize
                          ? "bg-[#0041b9] text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Fixed Default
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, dynamicTeamSize: true })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        settings.dynamicTeamSize
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Dynamic / No Limit
                    </button>
                  </div>
                </div>

                {!settings.dynamicTeamSize ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">
                      Default Max Players Per Team
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      required
                      value={settings.defaultTeamMaxPlayers !== undefined ? settings.defaultTeamMaxPlayers : 15}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === "") {
                          setSettings({ ...settings, defaultTeamMaxPlayers: "" });
                        } else {
                          const parsed = parseInt(raw, 10);
                          if (!isNaN(parsed)) {
                            setSettings({ ...settings, defaultTeamMaxPlayers: Math.min(500, Math.max(1, parsed)) });
                          }
                        }
                      }}
                      onBlur={() => {
                        if (settings.defaultTeamMaxPlayers === "" || Number(settings.defaultTeamMaxPlayers) < 1) {
                          setSettings((prev) => ({ ...prev, defaultTeamMaxPlayers: 15 }));
                        }
                      }}
                      className="w-full sm:w-56 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-900 focus:ring-2 focus:ring-[#0041b9]"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Default squad cap for each franchise team unless customized per team (Current default: {settings.defaultTeamMaxPlayers || 15} players).
                    </p>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
                    Dynamic Mode Enabled: Teams using the default setting have no fixed player cap and can draft players freely within their auction purse.
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={applySquadPolicyToAll}
                    onChange={(e) => setApplySquadPolicyToAll(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#0041b9] focus:ring-[#0041b9] cursor-pointer"
                  />
                  <span>Also apply this setting to teams that currently have custom per-team player limits</span>
                </label>
              </div>

              {/* About Section Photos Manager */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700">About Section Photos</label>
                  <button
                    type="button"
                    onClick={() => document.getElementById("add-about-photo-input").click()}
                    className="text-xs px-2.5 py-1 rounded-lg bg-[#0041b9]/10 text-[#0041b9] hover:bg-[#0041b9]/20 font-semibold transition-colors"
                  >
                    + Add Photo
                  </button>
                </div>
                <input
                  type="file"
                  id="add-about-photo-input"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleNewPhotoUpload}
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(settings.aboutPhotos || ["/images/gpl-card-1.jpg", "/images/gpl-card-2.jpg"]).map((photo, idx) => (
                    <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-[9/16]">
                      <img src={photo} alt={`About ${idx + 1}`} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <label className="cursor-pointer p-1.5 rounded-lg bg-white/90 text-slate-800 text-[10px] font-bold hover:bg-white">
                          Replace
                          <input type="file" accept="image/*" className="sr-only" onChange={(e) => handleReplacePhoto(idx, e)} />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          className="p-1.5 rounded-lg bg-red-500 text-white text-[10px] font-bold hover:bg-red-600"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Hover over a photo to replace or remove it. Click &quot;+ Add Photo&quot; to upload a new one. Changes save when you click &quot;Save Tournament Settings&quot;.
                </p>
              </div>

              {/* Dynamic QR Live Preview */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-32 h-32 bg-white rounded-lg p-2 border border-slate-200 flex items-center justify-center shrink-0 shadow-xs">
                  {adminQrPreview ? (
                    <img src={adminQrPreview} alt="Live Instagram QR Preview" className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-[10px] text-slate-400">Generating...</span>
                  )}
                </div>
                <div className="space-y-1 text-center sm:text-left">
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-pink-100 text-pink-700 text-[10px] font-bold uppercase tracking-wider mb-1">
                    <InstagramIcon className="w-3 h-3" />
                    <span>Dynamic Live Preview</span>
                  </div>
                  <h4 className="text-xs font-bold text-slate-900">Official Instagram Follow QR Code</h4>
                  <p className="text-[11px] text-slate-500">
                    This QR code automatically encodes <code className="bg-slate-200 px-1 py-0.5 rounded font-mono text-[10px] text-slate-800">https://instagram.com/{(settings.instagramUsername || "mi_sandeep_jadhav").replace(/^@/, '')}</code>. Players scan it to follow your profile before uploading screenshot proof.
                  </p>
                </div>
              </div>

              {/* Main Hero Top Banner */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <span>🏏</span>
                      <span>Homepage Hero Top Banner</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      The large widescreen banner displayed at the very top of the website. High resolution (2K/4K recommended).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer text-xs px-3 py-1.5 rounded-lg bg-[#0041b9] text-white hover:bg-[#00369a] font-semibold transition-colors flex items-center gap-1.5 shadow-xs">
                      <span>Upload HD Banner</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={handleBannerUpload}
                      />
                    </label>
                    {settings.bannerUrl && settings.bannerUrl !== "/images/gpl-banner.jpg" && (
                      <button
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, bannerUrl: "/images/gpl-banner.jpg" }))}
                        className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300 font-semibold transition-colors"
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-300 bg-slate-900 w-full max-h-56 flex items-center justify-center">
                  <img
                    src={settings.bannerUrl || "/images/gpl-banner.jpg"}
                    alt="Homepage Hero Top Banner Preview"
                    className="w-full h-auto max-h-56 object-contain"
                  />
                </div>
              </div>

              {/* Rules & Regulation Poster */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <span>📜</span>
                      <span>Rules & Regulations Poster</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      The official tournament poster displayed alongside the Rules &amp; Regulations section on the homepage.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer text-xs px-3 py-1.5 rounded-lg bg-[#059669] text-white hover:bg-[#047857] font-semibold transition-colors flex items-center gap-1.5 shadow-xs">
                      <span>Upload Poster</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={handleRulesPosterUpload}
                      />
                    </label>
                    {settings.rulesPosterUrl && settings.rulesPosterUrl !== "/images/gpl-auction.jpg" && (
                      <button
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, rulesPosterUrl: "/images/gpl-auction.jpg" }))}
                        className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 hover:bg-slate-300 font-semibold transition-colors"
                      >
                        Reset Default
                      </button>
                    )}
                  </div>
                </div>
                <div className="rounded-xl overflow-hidden border border-slate-300 bg-slate-900 w-full max-h-64 flex items-center justify-center">
                  <img
                    src={settings.rulesPosterUrl || "/images/gpl-auction.jpg"}
                    alt="Rules and Regulations Poster Preview"
                    className="w-full h-auto max-h-64 object-contain"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="w-full py-3 rounded-xl bg-[#0041b9] hover:bg-[#003399] disabled:bg-slate-400 text-white font-bold text-sm shadow-md transition-all active:scale-98 cursor-pointer"
                >
                  {savingSettings ? "Saving Settings..." : "Save Tournament Settings"}
                </button>
              </div>

            </form>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 5: TOURNAMENT RULES */}
        {/* ========================================================================= */}
        {activeTab === "rules" && (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-4 sm:p-8 shadow-xs space-y-6">
            
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#081a36]">Official Tournament Rules &amp; Regulations</h2>
              <p className="text-xs text-slate-500">Live rules displayed to prospective players on the public portal</p>
            </div>

            <div className="space-y-2.5">
              {rules.map((rule, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                >
                  {editingRuleIdx === idx ? (
                    <div className="flex-1 flex items-center gap-2">
                      <input
                        type="text"
                        value={editingRuleText}
                        onChange={(e) => setEditingRuleText(e.target.value)}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-blue-400 bg-white text-slate-800 text-xs focus:outline-none"
                        autoFocus
                      />
                      <button
                        onClick={() => handleSaveEditRule(idx)}
                        className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                        title="Save Rule"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={handleCancelEditRule}
                        className="p-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg cursor-pointer"
                        title="Cancel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start gap-2.5 flex-1 pr-2">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-[#0041b9] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span className="text-slate-800 leading-relaxed font-medium">{rule}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleMoveRule(idx, "up")}
                          disabled={idx === 0}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleMoveRule(idx, "down")}
                          disabled={idx === rules.length - 1}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleStartEditRule(idx, rule)}
                          className="p-1 text-slate-400 hover:text-[#0041b9] rounded cursor-pointer"
                          title="Edit Rule"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteRule(idx)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title="Delete Rule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>

            {/* Add Rule Textarea (3 lines) */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <label className="text-xs font-bold text-slate-700 block">Add New Tournament Rule</label>
              <textarea
                rows={3}
                placeholder="Type new tournament rule here (e.g. Batsman must wear mandatory helmet while batting)..."
                value={newRuleText}
                onChange={(e) => setNewRuleText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-[#0041b9] outline-none resize-none leading-relaxed bg-slate-50 focus:bg-white transition-all"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddRule}
                  disabled={!newRuleText.trim()}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#0041b9] hover:bg-[#003399] disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs transition-all shadow-xs flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Rule</span>
                </button>
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 6: FREQUENTLY ASKED QUESTIONS (FAQS) */}
        {/* ========================================================================= */}
        {activeTab === "faqs" && (
          <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-4 sm:p-8 shadow-xs space-y-6">
            
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#081a36]">Frequently Asked Questions (FAQs)</h2>
                <p className="text-xs text-slate-500">Live Q&amp;A accordion displayed to prospective players on the public portal</p>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-50 text-[#059669] font-bold text-xs border border-emerald-200 shrink-0">
                {faqs.length} FAQs
              </span>
            </div>

            <div className="space-y-3">
              {faqs.map((faq, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs transition-all"
                >
                  {editingFaqIdx === idx ? (
                    <div className="space-y-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Question</label>
                        <input
                          type="text"
                          value={editingFaqQ}
                          onChange={(e) => setEditingFaqQ(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-blue-400 bg-white text-slate-800 text-xs font-semibold focus:outline-none"
                          autoFocus
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Answer</label>
                        <textarea
                          rows={3}
                          value={editingFaqA}
                          onChange={(e) => setEditingFaqA(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-blue-400 bg-white text-slate-800 text-xs focus:outline-none resize-none leading-relaxed"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCancelEditFaq}
                          className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditFaq(idx)}
                          className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save Changes</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 flex-1 pr-2">
                          <span className="w-5 h-5 rounded-full bg-emerald-100 text-[#059669] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                            Q{idx + 1}
                          </span>
                          <span className="text-slate-900 font-bold text-xs sm:text-sm leading-snug">
                            {faq.q}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleMoveFaq(idx, "up")}
                            disabled={idx === 0}
                            className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded cursor-pointer transition-colors"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleMoveFaq(idx, "down")}
                            disabled={idx === faqs.length - 1}
                            className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded cursor-pointer transition-colors"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleStartEditFaq(idx, faq)}
                            className="p-1.5 text-slate-400 hover:text-[#0041b9] rounded cursor-pointer transition-colors"
                            title="Edit FAQ"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteFaq(idx)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded cursor-pointer transition-colors"
                            title="Delete FAQ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-2.5 pl-7 text-slate-600 leading-relaxed font-normal text-xs bg-white/70 p-2.5 rounded-lg border border-slate-100">
                        {faq.a}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Add FAQ Form */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <label className="text-xs font-bold text-slate-700 block">Add New Question &amp; Answer</label>
              <input
                type="text"
                placeholder="Question (e.g. Can players from outside Ward 51 or 54 participate?)"
                value={newFaqQ}
                onChange={(e) => setNewFaqQ(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-[#059669] outline-none bg-slate-50 focus:bg-white transition-all"
              />
              <textarea
                rows={3}
                placeholder="Answer (e.g. No, participation is strictly reserved for residents of Ward 51 and 54)..."
                value={newFaqA}
                onChange={(e) => setNewFaqA(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-[#059669] outline-none resize-none leading-relaxed bg-slate-50 focus:bg-white transition-all"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddFaq}
                  disabled={!newFaqQ.trim() || !newFaqA.trim() || savingFaqs}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#059669] hover:bg-[#047857] disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingFaqs ? "Saving FAQ..." : "Add FAQ"}</span>
                </button>
              </div>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 8: FEATURES & TOURNAMENT AWARDS */}
        {/* ========================================================================= */}
        {activeTab === "awards" && (
          <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-4 sm:p-8 shadow-xs space-y-6">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-[#081a36]">Features &amp; Tournament Awards</h2>
                <p className="text-xs text-slate-500">
                  Manage the cards displayed in the &quot;Features &amp; Awards&quot; section on the public homepage.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetAwards}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Reset to original 9 award cards"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>
                <span className="px-3 py-1.5 rounded-full bg-emerald-50 text-[#059669] font-bold text-xs border border-emerald-200 shrink-0">
                  {awards.length} Cards
                </span>
              </div>
            </div>

            {/* Awards Grid List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {awards.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between text-xs transition-all hover:border-slate-300"
                >
                  {editingAwardIdx === idx ? (
                    <div className="space-y-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Card Title</label>
                        <input
                          type="text"
                          value={editingAwardTitle}
                          onChange={(e) => setEditingAwardTitle(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-blue-400 bg-white text-slate-800 text-xs font-bold focus:outline-none"
                          placeholder="e.g. Winner &amp; Runner-Up"
                          autoFocus
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">
                          Prize / Value Details (multi-line supported)
                        </label>
                        <textarea
                          rows={2}
                          value={editingAwardValue}
                          onChange={(e) => setEditingAwardValue(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-blue-400 bg-white text-slate-800 text-xs focus:outline-none resize-none leading-relaxed"
                          placeholder="e.g. Winner: ₹50,000&#10;Runner-Up: ₹35,000"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 block mb-1">Icon Symbol</label>
                        <select
                          value={editingAwardIcon}
                          onChange={(e) => setEditingAwardIcon(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:outline-none"
                        >
                          <option value="emoji_events">🏆 emoji_events (Trophy)</option>
                          <option value="military_tech">🎖️ military_tech (Medal)</option>
                          <option value="sports_cricket">🏏 sports_cricket (Cricket)</option>
                          <option value="sports">📣 sports (Whistle / Match)</option>
                          <option value="stadium">🏟️ stadium (Ground / Bowler)</option>
                          <option value="badge">🪪 badge (Registration Kit)</option>
                          <option value="groups">👥 groups (Teams)</option>
                          <option value="monetization_on">💰 monetization_on (Cash)</option>
                          <option value="workspace_premium">⭐ workspace_premium (Ribbon)</option>
                          <option value="star">✨ star (Star Award)</option>
                          <option value="celebration">🎉 celebration (Party / Bash)</option>
                        </select>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCancelEditAward}
                          className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Cancel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEditAward(idx)}
                          className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save Changes</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="material-symbols-outlined text-[20px] text-[#059669] select-none p-1.5 rounded-lg bg-emerald-50 border border-emerald-100"
                            style={{ fontVariationSettings: "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24" }}
                          >
                            {item.iconName || "emoji_events"}
                          </span>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                              Card #{idx + 1}
                            </span>
                            <h4 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">
                              {item.title}
                            </h4>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleMoveAward(idx, "up")}
                            disabled={idx === 0}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded cursor-pointer"
                            title="Move Left / Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleMoveAward(idx, "down")}
                            disabled={idx === awards.length - 1}
                            className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20 rounded cursor-pointer"
                            title="Move Right / Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleStartEditAward(idx, item)}
                            className="p-1 text-slate-400 hover:text-[#0041b9] rounded cursor-pointer"
                            title="Edit Card"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteAward(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            title="Delete Card"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 p-2.5 rounded-lg bg-white border border-slate-100 text-xs font-semibold text-slate-700 whitespace-pre-line leading-relaxed">
                        {item.value}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Add New Award / Feature Card Form */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 block">Add New Feature or Award Card</label>
                <span className="text-[11px] text-slate-400">Card will instantly reflect on the public website</span>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    placeholder="Card Title (e.g. Best Fielder / Maximum Sixes)"
                    value={newAwardTitle}
                    onChange={(e) => setNewAwardTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-[#059669] outline-none bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <select
                    value={newAwardIcon}
                    onChange={(e) => setNewAwardIcon(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-[#059669] outline-none bg-slate-50 focus:bg-white"
                  >
                    <option value="emoji_events">🏆 Trophy (emoji_events)</option>
                    <option value="military_tech">🎖️ Medal (military_tech)</option>
                    <option value="sports_cricket">🏏 Cricket Bat (sports_cricket)</option>
                    <option value="sports">📣 Whistle (sports)</option>
                    <option value="stadium">🏟️ Stadium (stadium)</option>
                    <option value="badge">🪪 Kit / Badge (badge)</option>
                    <option value="groups">👥 Teams (groups)</option>
                    <option value="monetization_on">💰 Cash (monetization_on)</option>
                    <option value="workspace_premium">⭐ Premium Ribbon</option>
                    <option value="star">✨ Star Award</option>
                    <option value="celebration">🎉 Celebration</option>
                  </select>
                </div>
              </div>

              <textarea
                rows={2}
                placeholder="Prize or feature details (e.g. ₹2,500 Cash Prize + Trophy)..."
                value={newAwardValue}
                onChange={(e) => setNewAwardValue(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-[#059669] outline-none resize-none leading-relaxed bg-slate-50 focus:bg-white"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleAddAward}
                  disabled={!newAwardTitle.trim() || !newAwardValue.trim() || savingAwards}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#059669] hover:bg-[#047857] disabled:bg-slate-300 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{savingAwards ? "Saving..." : "Add Award Card"}</span>
                </button>
              </div>
            </div>

          </div>
        )}

      </main>

      {/* ========================================================================= */}
      {/* MODAL: INSPECT PLAYER FULL DETAILS */}
      {/* ========================================================================= */}
      {inspectPlayer && (
        <div className="fixed inset-0 z-[80] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full p-4 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-4 animate-scaleUp">
            
            {/* Navigation Header */}
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevInspectPlayer}
                  disabled={currentInspectIdx <= 0}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  title="Previous Player (← Arrow Left)"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="text-xs font-mono font-bold text-slate-500">
                  {currentInspectIdx >= 0 ? `${currentInspectIdx + 1} / ${filteredPlayers.length}` : ""}
                </span>
                <button
                  type="button"
                  onClick={handleNextInspectPlayer}
                  disabled={currentInspectIdx >= filteredPlayers.length - 1}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  title="Next Player (→ Arrow Right)"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <a
                  href={`tel:${inspectPlayer.phone}`}
                  className="px-2 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold inline-flex items-center gap-1 border border-blue-200"
                  title="Call Player"
                >
                  <Phone className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden sm:inline">Call</span>
                </a>
                <button
                  type="button"
                  onClick={() => { const p = inspectPlayer; setInspectPlayer(null); setEditPlayer(p); }}
                  className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                  title="Edit Player Details"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>
                <button
                  onClick={() => setInspectPlayer(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 ml-1"
                  title="Close (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-full bg-blue-100 text-[#0041b9] flex items-center justify-center font-bold text-lg overflow-hidden cursor-pointer border-2 border-blue-200 shrink-0"
                onClick={() => inspectPlayer.photoUrl && !inspectPlayer.photoUrl.includes('placeholder') && setFullScreenImage({ url: inspectPlayer.photoUrl, title: `Profile Photo - ${inspectPlayer.name}` })}
              >
                {inspectPlayer.photoUrl && !inspectPlayer.photoUrl.includes('placeholder') ? (
                  <img src={inspectPlayer.photoUrl} alt={inspectPlayer.name} className="w-full h-full object-cover" />
                ) : (
                  inspectPlayer.name[0]
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 leading-tight">{inspectPlayer.name}</h3>
                <span className="text-xs font-mono text-slate-400">
                  ID: #{inspectPlayer.regNumber || inspectPlayer.id} • {inspectPlayer.phone}
                </span>
              </div>
            </div>

            {/* Document Previews (4 Columns: Photo, Aadhaar Front, Aadhaar Back, Instagram Proof) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">

              {/* Profile Photo (only if provided) */}
              {inspectPlayer.photoUrl && !inspectPlayer.photoUrl.includes('placeholder') && (
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Profile Photo</span>
                  <div
                    onClick={() => setFullScreenImage({ url: inspectPlayer.photoUrl, title: `Profile Photo - ${inspectPlayer.name}` })}
                    className="h-32 sm:h-36 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center cursor-pointer group relative hover:border-[#0041b9]"
                  >
                    <img src={inspectPlayer.photoUrl} alt="Profile" className="max-h-full max-w-full object-cover" />
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                      <Maximize2 className="w-5 h-5" />
                    </div>
                  </div>
                </div>
              )}

              {/* Aadhaar Front */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Aadhaar Front</span>
                <div
                  onClick={() => setFullScreenImage({ url: inspectPlayer.aadhaarFrontUrl, title: `Aadhaar Card Front - ${inspectPlayer.name}` })}
                  className="h-32 sm:h-36 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center cursor-pointer group relative hover:border-[#0041b9]"
                >
                  <img src={inspectPlayer.aadhaarFrontUrl} alt="Aadhaar Front" className="max-h-full max-w-full object-contain" />
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                    <Maximize2 className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Aadhaar Back */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">Aadhaar Back</span>
                <div
                  onClick={() => setFullScreenImage({ url: inspectPlayer.aadhaarBackUrl, title: `Aadhaar Card Back - ${inspectPlayer.name}` })}
                  className="h-32 sm:h-36 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center cursor-pointer group relative hover:border-[#0041b9]"
                >
                  <img src={inspectPlayer.aadhaarBackUrl} alt="Aadhaar Back" className="max-h-full max-w-full object-contain" />
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                    <Maximize2 className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Instagram Follow Proof Screenshot */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-pink-600 uppercase block flex items-center gap-1">
                  <InstagramIcon className="w-3 h-3 text-pink-500" />
                  <span>Instagram Proof</span>
                </span>
                <div
                  onClick={() => setFullScreenImage({ url: inspectPlayer.paymentProofUrl, title: `Instagram Follow Proof - ${inspectPlayer.name}` })}
                  className="h-32 sm:h-36 rounded-xl bg-pink-50/50 border border-pink-200 overflow-hidden flex items-center justify-center cursor-pointer group relative hover:border-pink-500"
                >
                  {inspectPlayer.paymentProofUrl && !inspectPlayer.paymentProofUrl.includes('placeholder') ? (
                    <img src={inspectPlayer.paymentProofUrl} alt="Instagram Proof" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <div className="text-center p-2 text-slate-400 text-xs">No screenshot uploaded</div>
                  )}
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                    <Maximize2 className="w-5 h-5" />
                  </div>
                </div>
              </div>

            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Speciality</span>
                <span className="font-bold text-slate-900 truncate block">{inspectPlayer.speciality}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Age</span>
                <span className="font-bold text-slate-900 truncate block">
                  {inspectPlayer.age ? `${inspectPlayer.age} yrs` : (inspectPlayer.dob && !isNaN(new Date(inspectPlayer.dob).getFullYear()) ? `${Math.max(10, Math.min(80, new Date().getFullYear() - new Date(inspectPlayer.dob).getFullYear()))} yrs` : "—")}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Ward</span>
                <span className="font-bold text-slate-900 truncate block">{inspectPlayer.ward || "Ward 51"}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Uniform Kit</span>
                <span className="font-mono font-bold text-[#0041b9]">T: {inspectPlayer.tshirtSize} | P: {inspectPlayer.trackSize}</span>
              </div>
            </div>

            {/* Official Card View for Approved Players */}
            {inspectPlayer.paymentStatus === "Approved" && (
              <button
                type="button"
                onClick={() => setSelectedCardPlayer(inspectPlayer)}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-all"
              >
                <CreditCard className="w-4 h-4 text-amber-400" />
                <span>View &amp; Share Official Tournament Card</span>
              </button>
            )}

            {/* Quick Actions */}
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => handleUpdateStatus(inspectPlayer.id, "Approved")}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
              >
                Approve Player
              </button>
              <button
                onClick={() => { promptRejectPlayer(inspectPlayer); setInspectPlayer(null); }}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Reject Player
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: OFFICIAL PLAYER CARD VIEWER & DOWNLOAD */}
      {/* ========================================================================= */}
      {selectedCardPlayer && (
        <PlayerRegistrationCard
          player={selectedCardPlayer}
          regNum={selectedCardPlayer.displayId || selectedCardPlayer.id}
          photo={selectedCardPlayer.photoUrl}
          status="Approved"
          teamName={teams.find((t) => t.id === selectedCardPlayer.teamId)?.name}
          soldPrice={selectedCardPlayer.soldPrice}
          teamLogo={teams.find((t) => t.id === selectedCardPlayer.teamId)?.logo}
          teams={teams}
          onClose={() => setSelectedCardPlayer(null)}
        />
      )}

      {/* ========================================================================= */}
      {/* MODAL: FULL-SCREEN IMAGE ZOOM LIGHTBOX */}
      {/* ========================================================================= */}
      {fullScreenImage && (
        <div className="fixed inset-0 z-[95] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-4">
          
          <div className="w-full max-w-5xl flex items-center justify-between text-white mb-2 sm:mb-4 px-2">
            <span className="text-xs sm:text-base font-bold truncate pr-4">{fullScreenImage.title}</span>
            <button
              onClick={() => setFullScreenImage(null)}
              className="p-2 rounded-full bg-white/20 hover:bg-white/40 text-white transition-colors shrink-0"
              title="Close Image View"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>

          <div className="max-w-4xl max-h-[80vh] w-full flex items-center justify-center p-2">
            <img
              src={fullScreenImage.url}
              alt={fullScreenImage.title}
              className="max-h-[78vh] max-w-full object-contain rounded-lg shadow-2xl"
            />
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDIT PLAYER DETAILS */}
      {/* ========================================================================= */}
      {editPlayer && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-4">
            
            <button
              onClick={() => setEditPlayer(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base sm:text-lg font-bold text-slate-900">Edit Player: {editPlayer.name}</h3>

            <form onSubmit={handleSavePlayerEdit} className="space-y-3 text-xs">
              {/* Profile Photo Editor */}
              <div className="flex items-center gap-3.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="w-14 h-14 rounded-full bg-blue-100 text-[#0041b9] flex items-center justify-center font-bold text-lg overflow-hidden border-2 border-blue-200 shrink-0 shadow-xs">
                  {editPlayer.photoUrl && !editPlayer.photoUrl.includes("placeholder") ? (
                    <img src={editPlayer.photoUrl} alt={editPlayer.name} className="w-full h-full object-cover" />
                  ) : (
                    editPlayer.name?.[0] || "P"
                  )}
                </div>
                <div className="flex-1 space-y-1">
                  <span className="font-bold text-slate-700 block text-xs">Profile Photo</span>
                  <div className="flex items-center gap-2">
                    <label className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:border-[#0041b9] cursor-pointer text-[11px] font-semibold inline-flex items-center gap-1 shadow-2xs">
                      <UploadCloud className="w-3 h-3 text-[#0041b9]" />
                      <span>{editPlayer.photoUrl && !editPlayer.photoUrl.includes("placeholder") ? "Change Photo" : "Upload Photo"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const res = await compressImageToDataUrl(file);
                            if (res.dataUrl) {
                              setEditPlayer((prev) => ({ ...prev, photoUrl: res.dataUrl }));
                              showToast("Profile photo selected! Click 'Save Changes' to apply.", "success");
                            }
                          }
                        }}
                      />
                    </label>
                    {editPlayer.photoUrl && !editPlayer.photoUrl.includes("placeholder") && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditPlayer((prev) => ({ ...prev, photoUrl: "" }));
                          showToast("Photo removed. Click 'Save Changes' to apply.", "info");
                        }}
                        className="px-2 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 text-[11px] font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Aadhaar Documents Editor (Front & Back) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Aadhaar Front */}
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="w-12 h-12 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs overflow-hidden border border-slate-300 shrink-0 shadow-2xs">
                    {editPlayer.aadhaarFrontUrl && !editPlayer.aadhaarFrontUrl.includes("placeholder") ? (
                      <img src={editPlayer.aadhaarFrontUrl} alt="Aadhaar Front" className="w-full h-full object-cover" />
                    ) : (
                      <FileText className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <span className="font-bold text-slate-700 block text-xs truncate">Aadhaar Front</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <label className="px-2 py-0.5 rounded-md bg-white border border-slate-300 text-slate-700 hover:border-[#0041b9] cursor-pointer text-[10px] font-semibold inline-flex items-center gap-1 shadow-2xs">
                        <UploadCloud className="w-3 h-3 text-[#0041b9]" />
                        <span>{editPlayer.aadhaarFrontUrl && !editPlayer.aadhaarFrontUrl.includes("placeholder") ? "Change" : "Upload"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const res = await compressImageToDataUrl(file);
                              if (res.dataUrl) {
                                setEditPlayer((prev) => ({ ...prev, aadhaarFrontUrl: res.dataUrl }));
                                showToast("Aadhaar Front selected! Click 'Save Changes' to apply.", "success");
                              }
                            }
                          }}
                        />
                      </label>
                      {editPlayer.aadhaarFrontUrl && !editPlayer.aadhaarFrontUrl.includes("placeholder") && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditPlayer((prev) => ({ ...prev, aadhaarFrontUrl: "" }));
                            showToast("Aadhaar Front removed. Click 'Save Changes' to apply.", "info");
                          }}
                          className="px-1.5 py-0.5 rounded-md bg-red-50 text-red-600 hover:bg-red-100 text-[10px] font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Aadhaar Back */}
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="w-12 h-12 rounded-lg bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs overflow-hidden border border-slate-300 shrink-0 shadow-2xs">
                    {editPlayer.aadhaarBackUrl && !editPlayer.aadhaarBackUrl.includes("placeholder") ? (
                      <img src={editPlayer.aadhaarBackUrl} alt="Aadhaar Back" className="w-full h-full object-cover" />
                    ) : (
                      <FileText className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <span className="font-bold text-slate-700 block text-xs truncate">Aadhaar Back</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <label className="px-2 py-0.5 rounded-md bg-white border border-slate-300 text-slate-700 hover:border-[#0041b9] cursor-pointer text-[10px] font-semibold inline-flex items-center gap-1 shadow-2xs">
                        <UploadCloud className="w-3 h-3 text-[#0041b9]" />
                        <span>{editPlayer.aadhaarBackUrl && !editPlayer.aadhaarBackUrl.includes("placeholder") ? "Change" : "Upload"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const res = await compressImageToDataUrl(file);
                              if (res.dataUrl) {
                                setEditPlayer((prev) => ({ ...prev, aadhaarBackUrl: res.dataUrl }));
                                showToast("Aadhaar Back selected! Click 'Save Changes' to apply.", "success");
                              }
                            }
                          }}
                        />
                      </label>
                      {editPlayer.aadhaarBackUrl && !editPlayer.aadhaarBackUrl.includes("placeholder") && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditPlayer((prev) => ({ ...prev, aadhaarBackUrl: "" }));
                            showToast("Aadhaar Back removed. Click 'Save Changes' to apply.", "info");
                          }}
                          className="px-1.5 py-0.5 rounded-md bg-red-50 text-red-600 hover:bg-red-100 text-[10px] font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Full Name</label>
                <input
                  type="text"
                  value={editPlayer.name || ""}
                  onChange={(e) => setEditPlayer({ ...editPlayer, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="player@example.com"
                  value={editPlayer.email || ""}
                  onChange={(e) => setEditPlayer({ ...editPlayer, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Phone</label>
                  <input
                    type="text"
                    value={editPlayer.phone || ""}
                    onChange={(e) => setEditPlayer({ ...editPlayer, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Ward</label>
                  <select
                    value={editPlayer.ward || "Ward 51"}
                    onChange={(e) => setEditPlayer({ ...editPlayer, ward: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="Ward 51">Ward 51</option>
                    <option value="Ward 54">Ward 54</option>
                    <option value="Other Ward">Other Ward</option>
                  </select>
                </div>
              </div>

              {/* Date of Birth (DOB) and Age */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Date of Birth (DOB)</label>
                  <input
                    type="date"
                    value={editPlayer.dob ? (editPlayer.dob.includes("T") ? editPlayer.dob.split("T")[0] : editPlayer.dob) : ""}
                    onChange={(e) => {
                      const newDob = e.target.value;
                      let newAge = editPlayer.age;
                      if (newDob) {
                        const birthYear = new Date(newDob).getFullYear();
                        if (!isNaN(birthYear)) {
                          newAge = Math.max(10, Math.min(80, new Date().getFullYear() - birthYear));
                        }
                      }
                      setEditPlayer({ ...editPlayer, dob: newDob, age: newAge });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Age {editPlayer.age ? `(${editPlayer.age} yrs)` : ""}
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="80"
                    placeholder="e.g. 24"
                    value={editPlayer.age !== undefined && editPlayer.age !== null ? editPlayer.age : ""}
                    onChange={(e) => setEditPlayer({ ...editPlayer, age: parseInt(e.target.value, 10) || null })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Cricket Role / Speciality</label>
                <select
                  value={editPlayer.speciality || "Right-hand batsman"}
                  onChange={(e) => setEditPlayer({ ...editPlayer, speciality: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                >
                  <option value="Right-hand batsman">Right-hand batsman</option>
                  <option value="Left-hand batsman">Left-hand batsman</option>
                  <option value="Right-hand bowler">Right-hand bowler</option>
                  <option value="Left-hand bowler">Left-hand bowler</option>
                  <option value="All-rounder">All-rounder</option>
                  <option value="Wicket keeper batsman">Wicket keeper batsman</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">T-shirt Size</label>
                  <select
                    value={editPlayer.tshirtSize}
                    onChange={(e) => setEditPlayer({ ...editPlayer, tshirtSize: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="Small">Small</option>
                    <option value="Medium">Medium</option>
                    <option value="Large">Large</option>
                    <option value="X-large">X-large</option>
                    <option value="XX-Large">XX-Large</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Track Size</label>
                  <select
                    value={editPlayer.trackSize}
                    onChange={(e) => setEditPlayer({ ...editPlayer, trackSize: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="30">30</option>
                    <option value="32">32</option>
                    <option value="34">34</option>
                    <option value="36">36</option>
                    <option value="38">38</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditPlayer(null)}
                  className="flex-1 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingPlayer}
                  className="flex-1 py-2 rounded-lg bg-[#0041b9] hover:bg-[#003399] disabled:bg-[#0041b9]/70 text-white font-bold cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {isSavingPlayer ? (
                    <><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Saving...</span></>
                  ) : (
                    <span>Save Changes</span>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: EDIT FRANCHISE TEAM */}
      {/* ========================================================================= */}
      {editTeam && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto space-y-4">
            
            <button
              onClick={() => setEditTeam(null)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {editTeam.id ? `Edit Team: ${editTeam.name}` : "Create New Team"}
            </h3>

            <form onSubmit={handleSaveTeam} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Team Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Colony Super Kings"
                  value={editTeam.name || ""}
                  onChange={(e) => setEditTeam({ ...editTeam, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="font-bold text-slate-700 block mb-1">Short Code</label>
                  <input
                    type="text"
                    required
                    maxLength={3}
                    minLength={2}
                    placeholder="CSK"
                    value={editTeam.shortCode || ""}
                    onChange={(e) => setEditTeam({ ...editTeam, shortCode: e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 3) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono uppercase"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">Team Owner</label>
                  <input
                    type="text"
                    placeholder="Owner name(s)"
                    value={editTeam.owner || ""}
                    onChange={(e) => setEditTeam({ ...editTeam, owner: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Team Captain</label>
                <input
                  type="text"
                  placeholder="Captain name"
                  value={editTeam.captain || ""}
                  onChange={(e) => setEditTeam({ ...editTeam, captain: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Team Auction Purse / Budget</label>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  placeholder="10000000"
                  value={editTeam.initialPurse !== undefined ? editTeam.initialPurse : 10000000}
                  onChange={(e) => setEditTeam({ ...editTeam, initialPurse: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono font-bold text-slate-800"
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Initial budget allocated to this franchise for auction drafting (default 1 Cr / 1,00,00,000).
                </span>
              </div>

              {/* Squad Max Players / Dynamic Limit */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-xs">
                    Squad Player Limit (Max Players)
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-[#0041b9]">
                    {editTeam.maxPlayers === 0
                      ? "∞ Dynamic (Unlimited)"
                      : editTeam.maxPlayers !== null && editTeam.maxPlayers !== undefined && editTeam.maxPlayers !== 0
                      ? `Custom: ${editTeam.maxPlayers || (settings.defaultTeamMaxPlayers || 15)} Players`
                      : `Default (${settings.dynamicTeamSize ? "∞ Dynamic" : `${settings.defaultTeamMaxPlayers || 15} Players`})`}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditTeam({ ...editTeam, maxPlayers: null })}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      editTeam.maxPlayers === null || editTeam.maxPlayers === undefined
                        ? "bg-[#081a36] text-white border-[#081a36] shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Default ({settings.dynamicTeamSize ? "∞" : (settings.defaultTeamMaxPlayers || 15)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const currentEff = getSquadLimit(editTeam) || Number(settings.defaultTeamMaxPlayers) || 15;
                      setEditTeam({ ...editTeam, maxPlayers: currentEff });
                    }}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      editTeam.maxPlayers !== null && editTeam.maxPlayers !== undefined && editTeam.maxPlayers !== 0
                        ? "bg-[#0041b9] text-white border-[#0041b9] shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    Custom Limit
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditTeam({ ...editTeam, maxPlayers: 0 })}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      editTeam.maxPlayers === 0
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    ∞ Dynamic
                  </button>
                </div>

                {editTeam.maxPlayers !== null && editTeam.maxPlayers !== undefined && editTeam.maxPlayers !== 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditTeam({ ...editTeam, maxPlayers: Math.max(1, (parseInt(editTeam.maxPlayers, 10) || 15) - 1) })}
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-bold text-sm text-slate-700 cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={editTeam.maxPlayers}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === "") {
                          setEditTeam({ ...editTeam, maxPlayers: "" });
                        } else {
                          const parsed = parseInt(raw, 10);
                          if (!isNaN(parsed)) {
                            setEditTeam({ ...editTeam, maxPlayers: Math.min(500, Math.max(1, parsed)) });
                          }
                        }
                      }}
                      onBlur={() => {
                        if (editTeam.maxPlayers === "" || Number(editTeam.maxPlayers) < 1) {
                          setEditTeam((prev) => prev ? { ...prev, maxPlayers: Number(settings.defaultTeamMaxPlayers) || 15 } : prev);
                        }
                      }}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-center font-mono font-bold text-sm text-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => setEditTeam({ ...editTeam, maxPlayers: Math.min(500, (parseInt(editTeam.maxPlayers, 10) || 15) + 1) })}
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-bold text-sm text-slate-700 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                )}

                {editTeam.id && editTeam.maxPlayers !== "" && typeof editTeam.maxPlayers === "number" && editTeam.maxPlayers > 0 &&
                  players.filter((p) => p.teamId === editTeam.id).length > editTeam.maxPlayers && (
                  <p className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    Note: This team currently has {players.filter((p) => p.teamId === editTeam.id).length} assigned players, which exceeds {editTeam.maxPlayers}. Existing players remain assigned, but new additions will be blocked until increased.
                  </p>
                )}
              </div>

              {/* Logo Upload */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Team Logo Badge</label>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
                    {editTeam.logo ? (
                      <img src={editTeam.logo} alt="Team Logo" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <label className="flex-1 cursor-pointer">
                    <span className="px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold block text-center">
                      {uploadingLogo ? "Uploading Logo..." : "Upload Logo Image"}
                    </span>
                    <input type="file" accept="image/*" onChange={handleUploadLogo} className="sr-only" />
                  </label>
                </div>
              </div>

              {/* Theme Color Customization */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-700 text-xs">Franchise Theme Color</label>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded border" style={{ borderColor: editTeam.themeColor || "#0041b9", color: editTeam.themeColor || "#0041b9" }}>
                    {editTeam.themeColor || "#0041b9"}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={editTeam.themeColor || "#0041b9"}
                    onChange={(e) => setEditTeam({ ...editTeam, themeColor: e.target.value })}
                    className="w-12 h-10 rounded-lg border border-slate-300 p-0.5 cursor-pointer shrink-0"
                    title="Click to choose custom hex color"
                  />
                  <input
                    type="text"
                    value={editTeam.themeColor || "#0041b9"}
                    onChange={(e) => setEditTeam({ ...editTeam, themeColor: e.target.value })}
                    placeholder="#0041b9"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono font-semibold"
                  />
                </div>

                {/* Popular Franchise Palette Presets */}
                <div className="pt-2">
                  <div className="text-[10px] text-slate-400 font-semibold mb-1">Preset Themes:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { name: "Gold / CSK", color: "#eab308" },
                      { name: "Purple / KKR", color: "#7e22ce" },
                      { name: "Teal / GT", color: "#0d9488" },
                      { name: "Royal / DC", color: "#2563eb" },
                      { name: "Pink / RR", color: "#ec4899" },
                      { name: "Navy / MI", color: "#1d4ed8" },
                      { name: "Crimson / RCB", color: "#dc2626" },
                      { name: "Sunset / SRH", color: "#ea580c" },
                      { name: "Wine / PBKS", color: "#b91c1c" },
                      { name: "Sky / VBSG", color: "#0284c7" },
                      { name: "Emerald", color: "#059669" },
                      { name: "Dark", color: "#0f172a" }
                    ].map((palette) => (
                      <button
                        key={palette.color}
                        type="button"
                        onClick={() => setEditTeam({ ...editTeam, themeColor: palette.color })}
                        title={palette.name}
                        className={`w-6 h-6 rounded-md border transition-transform hover:scale-110 cursor-pointer ${
                          (editTeam.themeColor || "#0041b9").toLowerCase() === palette.color.toLowerCase()
                            ? "ring-2 ring-slate-800 scale-110 shadow-sm"
                            : "border-black/10"
                        }`}
                        style={{ backgroundColor: palette.color }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditTeam(null)}
                  disabled={savingTeam}
                  className="flex-1 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTeam}
                  className="flex-1 py-2.5 rounded-lg bg-[#0041b9] hover:bg-[#003399] disabled:bg-[#0041b9]/70 text-white font-bold text-xs cursor-pointer transition-all active:scale-98 flex items-center justify-center gap-1.5 disabled:cursor-not-allowed shadow-md"
                >
                  {savingTeam ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Team...</span>
                    </>
                  ) : (
                    <span>Save Team</span>
                  )}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

            {/* ========================================================================= */}
      {/* MODAL: VIEW TEAM PLAYERS / SQUAD ROSTER */}
      {/* ========================================================================= */}
      {viewSquadTeam && (() => {
        const activeSquadTeam = teams.find((t) => t.id === viewSquadTeam.id) || viewSquadTeam;
        const squadPlayers = players.filter((p) => p.teamId === activeSquadTeam.id);
        const squadLimit = getSquadLimit(activeSquadTeam);
        return (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-4 sm:p-6 shadow-2xl relative max-h-[90vh] flex flex-col space-y-4">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 p-1 flex items-center justify-center shrink-0">
                  {activeSquadTeam.logo ? (
                    <img src={activeSquadTeam.logo} alt={activeSquadTeam.name} className="max-h-full max-w-full object-contain" />
                  ) : (
                    <Trophy className="w-6 h-6 text-[#0041b9]" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base sm:text-lg leading-tight">{activeSquadTeam.name}</h3>
                  <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 font-medium">
                    <span className="font-mono font-bold text-blue-600">Code: {activeSquadTeam.shortCode}</span>
                    <span>•</span>
                    <span className="font-bold text-emerald-700">
                      {squadPlayers.length} / {squadLimit !== null ? `${squadLimit} Players` : "∞ Dynamic"} Assigned
                    </span>
                    {squadLimit !== null && (
                      <button
                        type="button"
                        onClick={() => handleQuickUpdateTeamLimit(activeSquadTeam.id, squadLimit + 1)}
                        className="px-1.5 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-[#0041b9] text-[10px] font-black cursor-pointer"
                        title="Increase squad limit by 1"
                      >
                        +1 Limit
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Print Team Squad Roster"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Print Roster</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewSquadTeam(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Team Purse Summary Banner */}
            <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-center">
              <div>
                <span className="text-[10px] text-slate-400 font-bold block uppercase">Total Purse</span>
                <span className="text-xs font-mono font-bold text-slate-800">
                  {(activeSquadTeam.initialPurse || 10000000).toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block uppercase">Spent</span>
                <span className="text-xs font-mono font-bold text-amber-700">
                  {(activeSquadTeam.spentPurse || 0).toLocaleString("en-IN")}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold block uppercase">Remaining</span>
                <span className="text-xs font-mono font-black text-emerald-700">
                  {(activeSquadTeam.remainingPurse !== undefined ? activeSquadTeam.remainingPurse : Math.max(0, (activeSquadTeam.initialPurse || 10000000) - (activeSquadTeam.spentPurse || 0))).toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Squad List */}
            <div className="flex-1 overflow-y-auto py-1 space-y-2 max-h-[55vh] pr-1">
              {squadPlayers.length === 0 ? (
                <div className="text-center py-10 text-slate-400 space-y-2 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <Users className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-xs font-bold text-slate-600">No players assigned to this team yet.</p>
                  <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                    Go to the Registrations tab to assign approved auction pool players to {activeSquadTeam.name}.
                  </p>
                </div>
              ) : (
                squadPlayers.map((player, idx) => (
                    <div
                      key={player.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3 text-xs hover:bg-slate-100/80 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-blue-100 text-[#0041b9] font-mono font-bold text-[11px] flex items-center justify-center shrink-0 cursor-pointer">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-slate-900 truncate">{player.name}</h4>
                            <span className="font-mono font-bold text-blue-600 text-[11px]">
                              #{player.regNumber || (player.id ? player.id.replace(/\D/g, "") : "")}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap mt-0.5">
                            <span className="font-medium text-slate-700">{player.speciality}</span>
                            <span>•</span>
                            <span>{player.ward}</span>
                            <span>•</span>
                            <span className="font-mono font-semibold">T:{player.tshirtSize} | P:{player.trackSize}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditPriceModal({ player, soldPrice: player.soldPrice || 0 })}
                          className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-mono font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                          title="Click to edit sold price"
                        >
                          <span>{Number(player.soldPrice || 0).toLocaleString("en-IN")}</span>
                          <Edit className="w-2.5 h-2.5 text-emerald-600" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInspectPlayer(player);
                          }}
                          className="p-1.5 rounded-lg bg-blue-50 text-[#0041b9] hover:bg-blue-100 transition-colors cursor-pointer"
                          title="View Full Profile"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleAssignTeam(player.id, "");
                          }}
                          className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors cursor-pointer"
                          title="Remove from Team"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <div className="text-slate-500 text-[11px]">
                Owner: <span className="font-bold text-slate-700">{activeSquadTeam.owner || "N/A"}</span> • Captain: <span className="font-bold text-slate-700">{activeSquadTeam.captain || "N/A"}</span>
              </div>
              <button
                type="button"
                onClick={() => setViewSquadTeam(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
              >
                Close
              </button>
            </div>

          </div>
        </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* MODAL: REJECT PLAYER WITH REASON */}
      {/* ========================================================================= */}
      {rejectPlayerModal && (
        <div className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl relative space-y-4">
            <button
              onClick={() => { setRejectPlayerModal(null); setRejectReason(""); }}
              className="absolute top-3 right-3 p-2 text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <UserX className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reject Player Registration</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{rejectPlayerModal.name} • ID: {rejectPlayerModal.regNumber || rejectPlayerModal.id}</p>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Reason for Rejection <span className="text-red-500">*</span></label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={4}
                placeholder="Enter the reason for rejection. This will be sent to the player by email."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-red-400 focus:ring-2 focus:ring-red-100 text-xs resize-none outline-none transition-all"
              />
              <p className="text-[11px] text-slate-400 mt-1">📧 This reason will be included in the rejection email sent to the player.</p>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => { setRejectPlayerModal(null); setRejectReason(""); }}
                disabled={isRejecting}
                className="flex-1 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmReject}
                disabled={isRejecting || !rejectReason.trim()}
                className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white font-bold text-xs cursor-pointer transition-all flex items-center justify-center gap-1.5 disabled:cursor-not-allowed"
              >
                {isRejecting ? (
                  <><Loader2 className="w-3.5 h-3.5 animate-spin" /><span>Rejecting...</span></>
                ) : (
                  <span>Confirm Rejection</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONFIRMATION MODAL */}
      {/* ========================================================================= */}
      {confirmModal && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl relative text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto cursor-pointer">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{confirmModal.title}</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{confirmModal.message}</p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setConfirmModal(null)}
                className="flex-1 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                className="flex-1 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs cursor-pointer"
              >
                {confirmModal.confirmText || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* FLOATING BULK OPERATIONS TOOLBAR */}
      {/* ========================================================================= */}
      {selectedIds.length > 0 && activeTab === "players" && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 bg-[#081a36]/95 backdrop-blur-md text-white px-4 py-3 rounded-2xl shadow-2xl border border-blue-500/30 flex flex-wrap items-center justify-between gap-3 max-w-2xl w-[92%] animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-mono font-bold text-xs border border-blue-400/30">
              {selectedIds.length} Selected
            </span>
            <button
              onClick={() => setSelectedIds([])}
              className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleBatchApprove}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
              title="Bulk approve selected registrations"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Approve ({selectedIds.length})</span>
            </button>

            <button
              onClick={() => {
                setBatchRejectReason("");
                setBatchRejectModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
              title="Bulk reject selected registrations"
            >
              <UserX className="w-3.5 h-3.5" />
              <span>Reject ({selectedIds.length})</span>
            </button>

            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  handleBatchAssignTeam(e.target.value);
                  e.target.value = "";
                }
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="" disabled>Assign Team...</option>
              <option value="unassign">— Unassign / Remove Team —</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* BATCH REJECT MODAL */}
      {/* ========================================================================= */}
      {batchRejectModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 text-red-600">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-bold text-slate-900 text-base">
                  Reject {selectedIds.length} Selected Players
                </h3>
              </div>
              <button
                onClick={() => setBatchRejectModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              You are about to mark <span className="font-bold text-red-600">{selectedIds.length}</span> player registration(s) as Rejected. Any team assignments for these players will be unassigned automatically.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Rejection Reason (will be recorded in notes)
              </label>
              <textarea
                rows={3}
                value={batchRejectReason}
                onChange={(e) => setBatchRejectReason(e.target.value)}
                placeholder="e.g., Address outside Ward 51/54 / Invalid payment proof / Underage..."
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setBatchRejectModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmBatchReject}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors cursor-pointer"
              >
                Confirm Batch Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: AUCTION DRAFT & BIDDING */}
      {/* ========================================================================= */}
      {auctionDraftModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setAuctionDraftModal(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-amber-100 text-amber-700">
                <Trophy className="w-5 h-5" />
              </span>
              <div>
                <h3 className="font-extrabold text-slate-900 text-base leading-tight">Auction Draft Player</h3>
                <p className="text-xs text-slate-500">Assign player to team with final sold bid price</p>
              </div>
            </div>

            {/* Target Team & Player preview */}
            {(() => {
              const targetTeam = teams.find((t) => t.id === auctionDraftModal.teamId);
              const player = auctionDraftModal.player;
              const teamMembersCount = players.filter((p) => p.teamId === targetTeam?.id && p.id !== player.id).length;
              const teamRemainingPurse = targetTeam?.remainingPurse !== undefined
                ? targetTeam.remainingPurse
                : Math.max(0, (targetTeam?.initialPurse || 100000) - (targetTeam?.spentPurse || 0));
              const currentBid = Math.max(0, Number(auctionDraftModal.soldPrice) || 0);
              const balanceAfterBid = teamRemainingPurse - currentBid;
              const isOverBudget = balanceAfterBid < 0;
              const teamLimit = targetTeam ? getSquadLimit(targetTeam) : (Number(settings.defaultTeamMaxPlayers) || 15);
              const isTeamFull = teamLimit !== null && teamMembersCount >= teamLimit;

              return (
                <div className="space-y-4 text-xs">
                  {/* Player Strip */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{player.name}</div>
                      <div className="text-slate-500 text-[11px] font-medium">
                        #{player.regNumber || player.id} • {player.age ? `${player.age}y` : (player.dob && !isNaN(new Date(player.dob).getFullYear()) ? `${Math.max(10, Math.min(80, new Date().getFullYear() - new Date(player.dob).getFullYear()))}y` : "")} • {player.speciality} • {player.ward}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      Approved
                    </span>
                  </div>

                  {/* Team Strip */}
                  <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-200/80 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0">
                        {targetTeam?.logo ? (
                          <img src={targetTeam.logo} alt={targetTeam.name} className="max-h-full max-w-full object-contain" />
                        ) : (
                          <Trophy className="w-5 h-5 text-blue-600" />
                        )}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900">{targetTeam?.name || "Selected Team"}</div>
                        <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5 flex-wrap">
                          <span>Squad: {teamMembersCount} / {teamLimit !== null ? `${teamLimit} Players` : "∞ Dynamic"}</span>
                          {targetTeam && teamLimit !== null && (
                            <button
                              type="button"
                              onClick={() => handleQuickUpdateTeamLimit(targetTeam.id, teamLimit + 1)}
                              className="px-1.5 py-0.2 rounded bg-blue-100 hover:bg-blue-200 text-[#0041b9] text-[10px] font-black cursor-pointer"
                              title="Increase max players for this team by 1"
                            >
                              +1
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-slate-400 font-bold uppercase">Available Purse</div>
                      <div className="font-mono font-black text-emerald-700 text-xs sm:text-sm">
                        {teamRemainingPurse.toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>

                  {/* Bid Input */}
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Sold Price / Winning Bid Amount (Min Base: 1,00,000)
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="100000"
                        step="10000"
                        value={auctionDraftModal.soldPrice}
                        onChange={(e) => setAuctionDraftModal({ ...auctionDraftModal, soldPrice: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-base font-bold text-slate-900 focus:ring-2 focus:ring-[#0041b9] outline-none"
                        autoFocus
                      />
                    </div>

                    {/* Quick increment buttons */}
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {[100000, 150000, 200000, 250000, 300000, 500000, 1000000].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setAuctionDraftModal({ ...auctionDraftModal, soldPrice: val })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            Number(auctionDraftModal.soldPrice) === val
                              ? "bg-[#081a36] text-white border-[#081a36]"
                              : "bg-white text-slate-700 hover:bg-slate-100 border-slate-200"
                          }`}
                        >
                          {val >= 10000000 ? `${val / 10000000} Cr` : `${val / 100000}L`}
                        </button>
                      ))}
                      {[25000, 50000, 100000, 200000].map((inc) => (
                        <button
                          key={`+${inc}`}
                          type="button"
                          onClick={() => setAuctionDraftModal({ ...auctionDraftModal, soldPrice: (Number(auctionDraftModal.soldPrice) || 0) + inc })}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer"
                        >
                          +{inc >= 100000 ? `${inc / 100000}L` : `${inc / 1000}k`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Purse Calculation Preview */}
                  <div className={`p-3 rounded-xl border ${isOverBudget ? "bg-red-50 border-red-200 text-red-800" : "bg-slate-50 border-slate-200 text-slate-700"}`}>
                    <div className="flex justify-between text-[11px] font-semibold mb-1">
                      <span>Purse Before Sale:</span>
                      <span className="font-mono">{teamRemainingPurse.toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-[11px] font-semibold mb-1">
                      <span>Sold Price Deducted:</span>
                      <span className="font-mono text-amber-700">- {currentBid.toLocaleString("en-IN")}</span>
                    </div>
                    <div className="flex justify-between text-xs font-black pt-1 border-t border-slate-200">
                      <span>Remaining After Sale:</span>
                      <span className={`font-mono ${isOverBudget ? "text-red-700" : "text-emerald-700"}`}>
                        {balanceAfterBid.toLocaleString("en-IN")}
                      </span>
                    </div>
                    {isOverBudget && (
                      <p className="text-[11px] text-red-600 font-bold mt-1.5 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Warning: Bid exceeds team's available budget!</span>
                      </p>
                    )}
                    {isTeamFull && (
                      <div className="mt-2 p-2.5 rounded-lg bg-red-50 border border-red-200 space-y-2">
                        <p className="text-[11px] text-red-700 font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Team already has {teamMembersCount}/{teamLimit} players (Limit reached)!</span>
                        </p>
                        {targetTeam && (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleQuickUpdateTeamLimit(targetTeam.id, teamLimit + 1)}
                              className="px-2.5 py-1 rounded-lg bg-[#0041b9] hover:bg-[#003399] text-white text-[10px] font-bold cursor-pointer"
                            >
                              + Increase Limit to {teamLimit + 1}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickUpdateTeamLimit(targetTeam.id, 0)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                            >
                              ∞ Make {targetTeam.shortCode || "Team"} Dynamic
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Modal Action Buttons */}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAuctionDraftModal(null)}
                      className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isTeamFull || !targetTeam}
                      onClick={() => {
                        handleAssignTeam(player.id, targetTeam.id, currentBid);
                        setAuctionDraftModal(null);
                      }}
                      className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Check className="w-4 h-4" />
                      <span>Confirm Draft &amp; Sell</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: QUICK EDIT PLAYER SOLD PRICE */}
      {/* ========================================================================= */}
      {editPriceModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 sm:p-6 shadow-2xl relative space-y-4">
            <button
              onClick={() => setEditPriceModal(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h3 className="font-extrabold text-slate-900 text-base leading-tight">Edit Auction Sold Price</h3>
              <p className="text-xs text-slate-500 font-medium">
                {editPriceModal.player.name} (#{editPriceModal.player.regNumber || editPriceModal.player.id})
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Sold Price</label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={editPriceModal.soldPrice}
                    onChange={(e) => setEditPriceModal({ ...editPriceModal, soldPrice: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-base font-bold text-slate-900 focus:ring-2 focus:ring-[#0041b9] outline-none"
                    autoFocus
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditPriceModal(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleUpdateSoldPrice(editPriceModal.player.id, editPriceModal.soldPrice);
                    setEditPriceModal(null);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#0041b9] hover:bg-[#003399] text-white font-bold shadow-md cursor-pointer"
                >
                  Save Price
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
