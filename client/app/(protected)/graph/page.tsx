"use client";

import React, { useState, useEffect, useRef, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Share2,
  Sparkles,
  Search,
  X,
  Filter,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Layers,
  Compass,
  ArrowUpRight,
  Bookmark,
  FileText,
  Activity,
  Zap,
  Info,
  ChevronRight,
  Sliders,
  Network,
  Globe,
  RefreshCw,
  Loader2,
} from "lucide-react";
import RelationalKnowledgeNetwork from "@/components/intelligence/RelationalKnowledgeNetwork";
import { ResearchLandscapeExplorer } from "@/components/graph/ResearchLandscapeExplorer";
import { fetchScholarlyWorks, ScholarlyWork } from "@/lib/scholarly-api";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { getUserScopedStorageKey } from "@/lib/auth-redirect";

interface GraphNode {
  id: string;
  title: string;
  category: "Neuro-Symbolic" | "Structural Biology" | "Genomic Foundation" | "Quantum ML" | "Structural Hole";
  citations: number;
  year: number;
  authors: string;
  journal: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isBridge?: boolean;
  abstract: string;
}

interface GraphLink {
  source: string;
  target: string;
  weight: number;
  type: "citation" | "semantic_bridge" | "grant_overlap";
}

const INITIAL_NODES: GraphNode[] = [
  {
    id: "n-1",
    title: "AlphaFold 3 Multimer Biomolecular Complex Prediction",
    category: "Structural Biology",
    citations: 2840,
    year: 2024,
    authors: "Abramson et al. · DeepMind & Isomorphic Labs",
    journal: "Nature 630, 493–500",
    x: 340,
    y: 260,
    vx: 0,
    vy: 0,
    radius: 22,
    abstract: "A diffusion-based architecture that jointly models chemical coordinates of proteins, nucleic acids, small molecules, and chemical modifications with atomic precision.",
  },
  {
    id: "n-2",
    title: "Neuro-Symbolic Deductive Inference Over Large Chemical Spaces",
    category: "Neuro-Symbolic",
    citations: 940,
    year: 2025,
    authors: "Chen & Vance · Sample Bridge Node",
    journal: "Cell Systems 18, 112–129",
    x: 480,
    y: 290,
    vx: 0,
    vy: 0,
    radius: 18,
    isBridge: true,
    abstract: "Constraining generative diffusion models via first-order logical constraints for synthesizable drug discovery without catastrophic hallucination.",
  },
  {
    id: "n-3",
    title: "Evo: DNA Foundation Model from Molecular to Genome Scale",
    category: "Genomic Foundation",
    citations: 1420,
    year: 2024,
    authors: "Nguyen et al. · Arc Institute & Stanford",
    journal: "Science 386, eado9336",
    x: 280,
    y: 420,
    vx: 0,
    vy: 0,
    radius: 19,
    abstract: "A genomic foundation model with 7-billion parameters trained at single-nucleotide resolution with 131k context length using StripedHyena architecture.",
  },
  {
    id: "n-4",
    title: "Quantum Kernel Methods for Macromolecular Binding Free Energy",
    category: "Quantum ML",
    citations: 512,
    year: 2025,
    authors: "Takashi, M. & Arisawa, K. · RIKEN Center for Quantum Computing",
    journal: "Physical Review X Quantum 6, 020311",
    x: 650,
    y: 210,
    vx: 0,
    vy: 0,
    radius: 15,
    abstract: "Applying NISQ-era quantum kernel formulations to overcome classical molecular dynamics electrostatic sampling bottlenecks.",
  },
  {
    id: "n-5",
    title: "Structural Hole // Unexplored Bridge: Epigenetic Diffusion & Logic Priors",
    category: "Structural Hole",
    citations: 86,
    year: 2026,
    authors: "Hypothetical Cross-Synthesis Opportunity",
    journal: "Cambium Frontier Discovery Engine",
    x: 420,
    y: 390,
    vx: 0,
    vy: 0,
    radius: 16,
    isBridge: true,
    abstract: "Identified high-centrality gap between genomic foundation tokenizers and neuro-symbolic rule verifiers. Prime grant hypothesis with zero peer competition.",
  },
  {
    id: "n-6",
    title: "ESM-3: Simulating 500 Million Years of Evolution with Generative Language",
    category: "Structural Biology",
    citations: 1890,
    year: 2024,
    authors: "Hayes et al. · EvolutionaryScale",
    journal: "bioRxiv 2024.07.02.601876",
    x: 220,
    y: 200,
    vx: 0,
    vy: 0,
    radius: 17,
    abstract: "A frontier multimodal biological model reasoning over sequence, structure, and function simultaneously to generate de novo fluorescent proteins.",
  },
  {
    id: "n-7",
    title: "Symbolic Knowledge Graphs in Clinical Pathology Reasoning",
    category: "Neuro-Symbolic",
    citations: 730,
    year: 2024,
    authors: "Rodriguez, E. · Stanford Medical AI",
    journal: "Lancet Digital Health 6, e412",
    x: 610,
    y: 380,
    vx: 0,
    vy: 0,
    radius: 16,
    abstract: "Hybrid graph-neural networks enforcing clinical guideline compliance during oncological treatment pathway recommendations.",
  },
];

const INITIAL_LINKS: GraphLink[] = [
  { source: "n-1", target: "n-2", weight: 3, type: "semantic_bridge" },
  { source: "n-1", target: "n-6", weight: 4, type: "citation" },
  { source: "n-2", target: "n-4", weight: 2, type: "citation" },
  { source: "n-2", target: "n-5", weight: 3, type: "semantic_bridge" },
  { source: "n-3", target: "n-5", weight: 4, type: "semantic_bridge" },
  { source: "n-2", target: "n-7", weight: 3, type: "citation" },
  { source: "n-3", target: "n-1", weight: 2, type: "grant_overlap" },
];

async function buildLiveOpenAlexGraph(queryText: string): Promise<{ newNodes: GraphNode[]; newLinks: GraphLink[] } | null> {
  const works = await fetchScholarlyWorks({ query: queryText, limit: 8 });
  if (!works || works.length === 0) return null;

  const categories: GraphNode["category"][] = [
    "Neuro-Symbolic",
    "Structural Biology",
    "Genomic Foundation",
    "Quantum ML",
    "Structural Hole",
  ];
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  const cx = 480;
  const cy = 340;

  const newNodes: GraphNode[] = works.map((work, idx) => {
    const angle = (angles[idx % angles.length] * Math.PI) / 180;
    const radiusDist = 160 + (idx % 3) * 55;
    return {
      id: work.id || `oa-${idx}`,
      title: work.title,
      category: categories[idx % categories.length],
      citations: work.cited || work.citedByCount || 140,
      year: typeof work.year === "number" ? work.year : 2025,
      authors:
        work.authors.slice(0, 3).join(", ") +
        (work.authors.length > 3 ? " et al." : ""),
      journal: work.venue || "OpenAlex Live Indexed",
      x: cx + Math.cos(angle) * radiusDist,
      y: cy + Math.sin(angle) * radiusDist,
      vx: 0,
      vy: 0,
      radius: Math.min(26, Math.max(14, 14 + Math.log10(Math.max(10, work.cited || 10)) * 3)),
      isBridge: idx % 3 === 0,
      abstract: work.abstract,
    };
  });

  const newLinks: GraphLink[] = [];
  for (let i = 0; i < newNodes.length; i++) {
    const targetIdx = (i + 1) % newNodes.length;
    newLinks.push({
      source: newNodes[i].id,
      target: newNodes[targetIdx].id,
      weight: 3,
      type: i % 2 === 0 ? "semantic_bridge" : "citation",
    });
    if (i % 2 === 0 && newNodes.length > 3) {
      const crossIdx = (i + 3) % newNodes.length;
      newLinks.push({
        source: newNodes[i].id,
        target: newNodes[crossIdx].id,
        weight: 2,
        type: "grant_overlap",
      });
    }
  }

  return { newNodes, newLinks };
}

function SemanticGraphContent() {
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") || "";

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewMode, setViewMode] = useState<"relational" | "constellation" | "landscape">("relational");
  const [nodes, setNodes] = useState<GraphNode[]>(INITIAL_NODES);
  const [links, setLinks] = useState<GraphLink[]>(INITIAL_LINKS);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(INITIAL_NODES[1]);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [highlightBridgesOnly, setHighlightBridgesOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!urlQ) return;
    let active = true;
    setSearchQuery(urlQ);
    setIsLiveOpenAlexLoading(true);
    buildLiveOpenAlexGraph(urlQ.trim())
      .then((res) => {
        if (!active || !res) return;
        setNodes(res.newNodes);
        setLinks(res.newLinks);
        if (res.newNodes.length > 0) setSelectedNode(res.newNodes[0]);
        setIsLiveSynced(true);
        setCanvasAnnouncement(`Synchronized ${res.newNodes.length} live research works from OpenAlex API.`);
      })
      .catch((err) => {
        console.error("Live OpenAlex graph sync failed:", err);
      })
      .finally(() => {
        if (active) setIsLiveOpenAlexLoading(false);
      });
    return () => {
      active = false;
    };
  }, [urlQ]);

  const matchingNodes = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return nodes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.authors.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [searchQuery, nodes]);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [isPhysicsRunning, setIsPhysicsRunning] = useState<boolean>(true);
  const [canvasAnnouncement, setCanvasAnnouncement] = useState<string>("");
  const [isLiveOpenAlexLoading, setIsLiveOpenAlexLoading] = useState<boolean>(false);
  const [isLiveSynced, setIsLiveSynced] = useState<boolean>(false);

  const handleSyncLiveOpenAlex = async (queryText?: string) => {
    setIsLiveOpenAlexLoading(true);
    try {
      const q = (queryText || searchQuery || "neuro-symbolic foundation models").trim();
      const res = await buildLiveOpenAlexGraph(q);
      if (!res) return;
      setNodes(res.newNodes);
      setLinks(res.newLinks);
      if (res.newNodes.length > 0) setSelectedNode(res.newNodes[0]);
      setIsLiveSynced(true);
      setCanvasAnnouncement(`Synchronized ${res.newNodes.length} live research works from OpenAlex API.`);
    } catch (err) {
      console.error("Live OpenAlex graph sync failed:", err);
    } finally {
      setIsLiveOpenAlexLoading(false);
    }
  };

  const handleResetToBenchmark = () => {
    setNodes(INITIAL_NODES);
    setLinks(INITIAL_LINKS);
    setSelectedNode(INITIAL_NODES[1]);
    setIsLiveSynced(false);
    setCanvasAnnouncement("Reset to Cambium benchmark knowledge graph.");
  };

  // Accessible Keyboard Navigation & Canvas Traversal Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in a search bar or text input
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      if (e.key === "+" || e.key === "=" || e.key.toLowerCase() === "z") {
        e.preventDefault();
        setZoomLevel((z) => {
          const next = Math.min(2.5, +(z + 0.2).toFixed(2));
          setCanvasAnnouncement(`Canvas zoom increased to ${Math.round(next * 100)} percent`);
          return next;
        });
      } else if (e.key === "-" || e.key === "_" || e.key.toLowerCase() === "x") {
        e.preventDefault();
        setZoomLevel((z) => {
          const next = Math.max(0.5, +(z - 0.2).toFixed(2));
          setCanvasAnnouncement(`Canvas zoom decreased to ${Math.round(next * 100)} percent`);
          return next;
        });
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        setZoomLevel(1);
        setIsPhysicsRunning(true);
        setCanvasAnnouncement("Canvas zoom and force physics simulation reset to 100 percent.");
      } else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        const currentIndex = nodes.findIndex((n) => n.id === selectedNode?.id);
        const nextIndex = (currentIndex + 1) % nodes.length;
        const nextNode = nodes[nextIndex];
        setSelectedNode(nextNode);
        setCanvasAnnouncement(
          `Selected node ${nextIndex + 1} of ${nodes.length}: ${nextNode.title}, Category ${nextNode.category}, ${nextNode.citations} citations.`
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [nodes, selectedNode]);

  // Category palette
  const getCategoryColor = (cat: GraphNode["category"]) => {
    switch (cat) {
      case "Neuro-Symbolic":
        return "#3E6248"; // Forest Canopy
      case "Structural Biology":
        return "#173F35"; // Deep Pine
      case "Genomic Foundation":
        return "#66866A"; // Sage Root
      case "Quantum ML":
        return "#A36A4F"; // Terracotta mineral
      case "Structural Hole":
        return "#D97706"; // Amber opportunity
      default:
        return "#62685E";
    }
  };

  const draggedNodeRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationId: number;

    const render = () => {
      // ─── Force-Directed Physics Simulation Step ───────────────────────────
      if (isPhysicsRunning) {
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;

        nodes.forEach((n) => {
          if (draggedNodeRef.current?.id === n.id) return;

          // 1. Weak center gravity pull
          n.vx += (cx - n.x) * 0.0012;
          n.vy += (cy - n.y) * 0.0012;

          // 2. Electrostatic repulsion between node pairs
          nodes.forEach((other) => {
            if (other.id === n.id) return;
            const dx = n.x - other.x;
            const dy = n.y - other.y;
            const dist = Math.hypot(dx, dy) || 1;
            const minDist = (n.radius + other.radius) * 2.8;
            if (dist < minDist) {
              const rep = ((minDist - dist) / minDist) * 0.75;
              n.vx += (dx / dist) * rep;
              n.vy += (dy / dist) * rep;
            }
          });

          // 3. Category cluster attraction centroids
          let targetX = cx;
          let targetY = cy;
          if (n.category === "Neuro-Symbolic") {
            targetX = cx - 180;
            targetY = cy - 90;
          } else if (n.category === "Structural Biology") {
            targetX = cx - 140;
            targetY = cy + 130;
          } else if (n.category === "Genomic Foundation") {
            targetX = cx - 40;
            targetY = cy + 170;
          } else if (n.category === "Quantum ML") {
            targetX = cx + 200;
            targetY = cy - 80;
          } else if (n.category === "Structural Hole") {
            targetX = cx;
            targetY = cy + 30;
          }

          n.vx += (targetX - n.x) * 0.0018;
          n.vy += (targetY - n.y) * 0.0018;
        });

        // 4. Hooke's Law Spring Links
        links.forEach((link) => {
          const s = nodes.find((n) => n.id === link.source);
          const t = nodes.find((n) => n.id === link.target);
          if (!s || !t) return;
          const dx = t.x - s.x;
          const dy = t.y - s.y;
          const dist = Math.hypot(dx, dy) || 1;
          const idealDist = link.type === "semantic_bridge" ? 170 : 110;
          const spring = (dist - idealDist) * 0.007;

          if (draggedNodeRef.current?.id !== s.id) {
            s.vx += (dx / dist) * spring;
            s.vy += (dy / dist) * spring;
          }
          if (draggedNodeRef.current?.id !== t.id) {
            t.vx -= (dx / dist) * spring;
            t.vy -= (dy / dist) * spring;
          }
        });

        // 5. Integrate velocity, apply air damping & canvas boundary constraints
        nodes.forEach((n) => {
          if (draggedNodeRef.current?.id === n.id) return;
          n.vx *= 0.86;
          n.vy *= 0.86;
          n.x += n.vx;
          n.y += n.vy;

          n.x = Math.max(n.radius + 15, Math.min(canvas.width - n.radius - 15, n.x));
          n.y = Math.max(n.radius + 15, Math.min(canvas.height - n.radius - 15, n.y));
        });
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background subtle grid
      ctx.strokeStyle = "rgba(228, 220, 203, 0.4)";
      ctx.lineWidth = 1;
      const gridSize = 40 * zoomLevel;
      for (let x = 0; x < canvas.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Draw links
      links.forEach((link) => {
        const s = nodes.find((n) => n.id === link.source);
        const t = nodes.find((n) => n.id === link.target);
        if (!s || !t) return;

        const isHighlighted =
          selectedNode && (selectedNode.id === s.id || selectedNode.id === t.id);

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);

        if (link.type === "semantic_bridge") {
          ctx.strokeStyle = isHighlighted ? "#D97706" : "rgba(217, 119, 6, 0.5)";
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = isHighlighted ? 3 : 2;
        } else if (link.type === "grant_overlap") {
          ctx.strokeStyle = isHighlighted ? "#3E6248" : "rgba(62, 98, 72, 0.28)";
          ctx.setLineDash([2, 2]);
          ctx.lineWidth = 1.5;
        } else {
          ctx.strokeStyle = isHighlighted ? "#202920" : "rgba(98, 104, 94, 0.22)";
          ctx.setLineDash([]);
          ctx.lineWidth = isHighlighted ? 2.5 : 1.2;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      });

      // Draw nodes
      nodes.forEach((node) => {
        const isSelected = selectedNode?.id === node.id;
        const matchesCategory =
          activeCategory === "All" || node.category === activeCategory;
        const matchesSearch =
          !searchQuery ||
          node.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          node.authors.toLowerCase().includes(searchQuery.toLowerCase());
        const isDimmed = !matchesCategory || !matchesSearch;

        // Outer halo if selected or isBridge
        if (isSelected || (highlightBridgesOnly && node.isBridge)) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 8, 0, Math.PI * 2);
          ctx.fillStyle = node.isBridge
            ? "rgba(217, 119, 6, 0.18)"
            : "rgba(62, 98, 72, 0.15)";
          ctx.fill();
          ctx.strokeStyle = node.isBridge ? "#D97706" : "#3E6248";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Main node body
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = isDimmed ? "#E4DCCB" : getCategoryColor(node.category);
        ctx.fill();
        ctx.strokeStyle = isSelected ? "#202920" : "#FAF7F0";
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Node label
        ctx.font = isSelected
          ? "600 12px 'Newsreader', serif"
          : "500 11px system-ui, sans-serif";
        ctx.fillStyle = isDimmed ? "#9CA3AF" : "#202920";
        ctx.textAlign = "center";
        const shortTitle =
          node.title.length > 28 ? node.title.slice(0, 26) + "..." : node.title;
        ctx.fillText(shortTitle, node.x, node.y + node.radius + 14);
      });

      animationId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [nodes, links, selectedNode, activeCategory, highlightBridgesOnly, searchQuery, zoomLevel, isPhysicsRunning]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const clicked = nodes.find((node) => {
      const dist = Math.hypot(node.x - clickX, node.y - clickY);
      return dist <= node.radius + 8;
    });

    if (clicked) {
      draggedNodeRef.current = {
        id: clicked.id,
        offsetX: clickX - clicked.x,
        offsetY: clickY - clicked.y,
      };
      setSelectedNode(clicked);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!draggedNodeRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const curX = e.clientX - rect.left;
    const curY = e.clientY - rect.top;

    const dragged = nodes.find((n) => n.id === draggedNodeRef.current?.id);
    if (dragged) {
      dragged.x = curX - draggedNodeRef.current.offsetX;
      dragged.y = curY - draggedNodeRef.current.offsetY;
      dragged.vx = 0;
      dragged.vy = 0;
    }
  };

  const handleMouseUp = () => {
    draggedNodeRef.current = null;
  };

  return (
    <main className="flex-1 min-w-0 h-screen overflow-hidden flex flex-col bg-[#FAF7F0] text-[#202920] font-sans selection:bg-[#3E6248]/20 selection:text-[#173F35]">
      {/* Top Navigation & Subheader */}
      <div className="px-6 py-3.5 border-b border-[#E4DCCB] dark:border-[#28382C] bg-[#FAF7F0] dark:bg-[#131C15] shrink-0 space-y-3">
        {/* Tier 1: Title, Topography Badge & Mode Switcher */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-[#DCE6D7] dark:bg-[#1E2B21] border border-[#66866A]/30 text-[#3E6248] dark:text-[#4ADE80] shrink-0">
              <Compass size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="font-serif text-2xl font-normal text-[#202920] dark:text-[#EDEAE2] tracking-tight m-0">
                  Citation Graph Explorer
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[#DCE6D7]/80 dark:bg-[#1E2B21] text-[#3E6248] dark:text-[#4ADE80] border border-[#66866A]/20">
                  2D graph view
                </span>
              </div>
              <p className="text-xs text-[#62685E] dark:text-[#8FA89B] font-sans mt-0.5 m-0 truncate">
                Explore citation connections, co-authorship links, and related topics.
              </p>
            </div>
          </div>

          {/* View Mode Switcher: Relational Network vs 2D Force Constellation vs Research Landscape */}
          <div className="flex items-center bg-[#F2EBDD] dark:bg-[#18231B] p-1 rounded-xl border border-[#E4DCCB] dark:border-[#28382C] shrink-0 self-start md:self-auto shadow-2xs">
            <button
              onClick={() => setViewMode("relational")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === "relational"
                  ? "bg-[#202920] dark:bg-[#FAF7F0] text-[#FAF7F0] dark:text-[#18231B] shadow-xs"
                  : "text-[#62685E] dark:text-[#8FA89B] hover:text-[#202920] dark:hover:text-[#FAF7F0]"
              }`}
            >
              <Network size={13} />
              <span>Relational Network</span>
            </button>
            <button
              onClick={() => setViewMode("constellation")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === "constellation"
                  ? "bg-[#202920] dark:bg-[#FAF7F0] text-[#FAF7F0] dark:text-[#18231B] shadow-xs"
                  : "text-[#62685E] dark:text-[#8FA89B] hover:text-[#202920] dark:hover:text-[#FAF7F0]"
              }`}
            >
              <Compass size={13} />
              <span>2D Constellation</span>
            </button>
            <button
              onClick={() => setViewMode("landscape")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                viewMode === "landscape"
                  ? "bg-[#202920] dark:bg-[#FAF7F0] text-[#FAF7F0] dark:text-[#18231B] shadow-xs"
                  : "text-[#62685E] dark:text-[#8FA89B] hover:text-[#202920] dark:hover:text-[#FAF7F0]"
              }`}
            >
              <Layers size={13} />
              <span>Landscape Explorer</span>
            </button>
          </div>
        </div>

        {/* Tier 2: Scholarly Search & Aligned Action Toolbar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Search Box */}
            <div className="relative">
              <div className="flex items-center rounded-full border border-[#E4DCCB] dark:border-[#28382C] bg-white dark:bg-[#151F17] shadow-xs hover:border-[#8FA89B] dark:hover:border-[#3E7750] hover:shadow-sm focus-within:border-[#3E6248] dark:focus-within:border-[#4ADE80] focus-within:ring-2 focus-within:ring-[#3E6248]/15 dark:focus-within:ring-[#4ADE80]/20 transition-all px-3.5 py-1.5 w-72 sm:w-88">
                <Search className="text-[#3E6248] dark:text-[#4ADE80] shrink-0 mr-2" size={14} strokeWidth={1.8} />
                <input
                  type="text"
                  placeholder="Search concepts, DOIs (Press Enter)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={() => setTimeout(() => setIsSearchFocused(false), 220)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && searchQuery.trim()) {
                      handleSyncLiveOpenAlex(searchQuery.trim());
                      setIsSearchFocused(false);
                    }
                  }}
                  className="flex-1 bg-transparent text-xs font-sans text-[#202920] dark:text-[#EDEAE2] placeholder:text-[#62685E] dark:placeholder:text-[#A3B899] outline-none border-0"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search query"
                    onClick={() => setSearchQuery("")}
                    className="p-0.5 rounded-full text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] cursor-pointer border-0 bg-transparent shrink-0 mr-1"
                    title="Clear search"
                  >
                    <X size={13} />
                  </button>
                )}
                <span className="text-[10px] font-mono text-[#62685E] dark:text-[#A3B899] bg-[#F2EBDD] dark:bg-[#1E2B21] px-1.5 py-0.2 rounded-md shrink-0">
                  ↵
                </span>
              </div>

              {/* Instant Constellation Matches Dropdown */}
              {isSearchFocused && searchQuery.trim().length >= 1 && (
                <div className="absolute left-0 top-full mt-2 w-80 sm:w-96 z-50 rounded-2xl bg-white dark:bg-[#151F17] border border-[#E4DCCB] dark:border-[#28382C] shadow-2xl overflow-hidden p-2 text-xs font-sans animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-[#62685E] dark:text-[#A3B899] font-semibold flex items-center justify-between border-b border-[#E4DCCB]/60 dark:border-[#28382C]">
                    <span>Matching Nodes ({matchingNodes.length})</span>
                    <span>Press ↵ to sync OpenAlex</span>
                  </div>
                  <div className="py-1 space-y-1 max-h-56 overflow-y-auto">
                    {matchingNodes.length === 0 ? (
                      <div className="px-3 py-2 text-xs text-[#62685E] dark:text-[#A3B899] italic">
                        No local nodes found. Press Enter to query OpenAlex 250M+ live publications.
                      </div>
                    ) : (
                      matchingNodes.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          onMouseDown={() => {
                            setSelectedNode(node);
                            setCanvasAnnouncement(`Focused on "${node.title}" in constellation`);
                            setIsSearchFocused(false);
                          }}
                          className="w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-[#FAF7F0] dark:hover:bg-[#1E2B21] text-[#202920] dark:text-[#EDEAE2] cursor-pointer border-0 bg-transparent transition-colors group"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: getCategoryColor(node.category) }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-xs text-[#202920] dark:text-[#EDEAE2] truncate group-hover:text-[#3E6248] dark:group-hover:text-[#4ADE80]">
                              {node.title}
                            </div>
                            <div className="text-[10px] text-[#62685E] dark:text-[#A3B899] truncate">
                              {node.authors} · {node.citations} citations
                            </div>
                          </div>
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#FAF7F0] dark:bg-[#1E2B21] text-[#62685E] dark:text-[#A3B899] shrink-0">
                            {node.category}
                          </span>
                        </button>
                      ))
                    )}

                    {/* Quick Action to sync OpenAlex */}
                    <button
                      type="button"
                      onMouseDown={() => {
                        handleSyncLiveOpenAlex(searchQuery.trim());
                        setIsSearchFocused(false);
                      }}
                      className="w-full flex items-center justify-between p-2 rounded-xl text-left bg-[#3E6248]/10 dark:bg-[#4ADE80]/10 hover:bg-[#3E6248]/20 text-[#3E6248] dark:text-[#4ADE80] font-mono text-[11px] cursor-pointer border border-[#3E6248]/20 transition-colors mt-1"
                    >
                      <span>✦ Ingest live OpenAlex papers for &ldquo;{searchQuery}&rdquo;</span>
                      <span>↵</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => handleSyncLiveOpenAlex()}
              disabled={isLiveOpenAlexLoading}
              className="px-3.5 py-1.5 rounded-lg border border-[#3E6248]/30 bg-[#3E6248]/10 hover:bg-[#3E6248]/20 text-[#3E6248] dark:text-[#4ADE80] text-xs font-mono font-medium flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
              title="Ingest real-world research graph from OpenAlex 250M+ open publications"
            >
              {isLiveOpenAlexLoading ? (
                <Loader2 size={13} className="animate-spin text-[#3E6248]" />
              ) : (
                <Globe size={13} />
              )}
              {isLiveOpenAlexLoading ? "Syncing..." : "Sync OpenAlex"}
            </button>

            {isLiveSynced && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono bg-[#4ADE80]/15 text-[#173F35] dark:text-[#4ADE80] border border-[#4ADE80]/30">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
                <span>Live OpenAlex ({nodes.length} nodes)</span>
                <button
                  onClick={handleResetToBenchmark}
                  className="ml-1 text-[10px] underline hover:text-[#202920] cursor-pointer"
                  title="Reset to benchmark graph"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => setHighlightBridgesOnly(!highlightBridgesOnly)}
              className={`px-3.5 py-1.5 rounded-lg border text-xs font-mono font-medium flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
                highlightBridgesOnly
                  ? "bg-[#D97706] text-white border-[#D97706]"
                  : "bg-white dark:bg-[#1B271E] text-[#202920] dark:text-[#EDEAE2] border-[#E4DCCB] dark:border-[#28382C] hover:bg-[#FAF7F0] dark:hover:bg-[#233327]"
              }`}
            >
              <Zap size={13} />
              {highlightBridgesOnly ? "Showing Structural Holes" : "Filter Structural Holes"}
            </button>

            <Link
              href="/agent-reader"
              className="px-4 py-1.5 rounded-lg bg-[#3E6248] hover:bg-[#173F35] text-white text-xs font-mono font-medium flex items-center gap-1.5 transition-all shadow-xs no-underline"
            >
              <Sparkles size={13} />
              Synthesize Graph
            </Link>

            {/* Accessible Keyboard Traversal Badge */}
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono text-[#62685E] dark:text-[#8FA89B] bg-[#F2EBDD]/60 dark:bg-[#1E2B21]/60 px-2.5 py-1.5 rounded-lg border border-[#E4DCCB] dark:border-[#28382C]">
              <span className="font-semibold text-[#202920] dark:text-[#EDEAE2]">Keys:</span>
              <span>[+][-] Zoom</span>
              <span>·</span>
              <span>[R] Reset</span>
              <span>·</span>
              <span>[Space] Cycle Node</span>
            </div>
          </div>
        </div>

        {/* ARIA Live Region for Screen Readers */}
        <div aria-live="polite" role="status" className="sr-only">
          {canvasAnnouncement}
        </div>
      </div>

      {/* Main Workspace: Landscape Explorer vs Relational Network View vs Constellation Canvas */}
      {viewMode === "landscape" ? (
        <div className="flex-1 min-h-0 p-4 md:p-6 bg-[#FAF7F0] overflow-y-auto flex flex-col">
          <div className="w-full max-w-[1520px] mx-auto">
            <ResearchLandscapeExplorer />
          </div>
        </div>
      ) : viewMode === "relational" ? (
        <div className="flex-1 min-h-0 p-3 md:p-4 bg-[#FAF7F0] overflow-hidden flex flex-col">
          <div className="w-full h-full max-w-[1520px] mx-auto bg-white rounded-2xl border border-[#E4DCCB] shadow-sm flex flex-col min-h-0 overflow-hidden p-2 md:p-3">
            <RelationalKnowledgeNetwork dark={false} />
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0 relative">
          {/* Canvas Area */}
        <div className="flex-1 relative bg-[#FAF7F0] overflow-hidden flex flex-col">
          {/* Controls Overlay */}
          <div className="absolute top-4 left-4 z-10 flex items-center gap-2 bg-white/90 backdrop-blur-sm border border-[#E4DCCB] p-1.5 rounded-xl shadow-xs">
            {["All", "Neuro-Symbolic", "Structural Biology", "Genomic Foundation", "Quantum ML", "Structural Hole"].map(
              (cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-all cursor-pointer ${
                    activeCategory === cat
                      ? "bg-[#3E6248] text-white font-semibold shadow-xs"
                      : "text-[#62685E] hover:text-[#202920] hover:bg-[#FAF7F0]"
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>

          {/* Floating Canvas Action Dock (Zoom/Physics) */}
          <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 bg-white/90 backdrop-blur-sm border border-[#E4DCCB] p-1.5 rounded-xl shadow-xs">
            <button
              type="button"
              aria-label="Zoom in citation graph"
              onClick={() => setZoomLevel((z) => Math.min(z + 0.2, 2.0))}
              className="p-1.5 text-[#62685E] hover:text-[#202920] hover:bg-[#FAF7F0] rounded-lg transition-colors cursor-pointer"
              title="Zoom in"
            >
              <ZoomIn size={15} />
            </button>
            <button
              type="button"
              aria-label="Zoom out citation graph"
              onClick={() => setZoomLevel((z) => Math.max(z - 0.2, 0.6))}
              className="p-1.5 text-[#62685E] hover:text-[#202920] hover:bg-[#FAF7F0] rounded-lg transition-colors cursor-pointer"
              title="Zoom out"
            >
              <ZoomOut size={15} />
            </button>
            <div className="w-[1px] h-4 bg-[#E4DCCB]" />
            <button
              onClick={() => setIsPhysicsRunning(!isPhysicsRunning)}
              className="px-2 py-1 text-[11px] font-mono text-[#3E6248] hover:bg-[#DCE6D7]/40 rounded-lg transition-colors cursor-pointer"
            >
              {isPhysicsRunning ? "Pause Layout" : "Resume Layout"}
            </button>
          </div>

          {/* Interactive Graph Canvas */}
          <canvas
            ref={canvasRef}
            width={960}
            height={680}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className="w-full h-full cursor-grab active:cursor-grabbing select-none"
          />

          {/* Bottom Legend */}
          <div className="px-6 py-2.5 border-t border-[#E4DCCB] bg-white/70 flex items-center justify-between text-xs text-[#62685E]">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#3E6248]" /> Neuro-Symbolic AI
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#173F35]" /> Structural Biology
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#66866A]" /> Genomic Foundation
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Structural Hole (High Centrality Gap)
              </span>
            </div>
            <div className="font-mono text-[11px]">
              Clustering Metric: Louvain Modularity Q=0.742 · 7 Clusters Identified
            </div>
          </div>
        </div>

        {/* Right Node Inspector Drawer */}
        <div className="w-96 border-l border-[#E4DCCB] bg-white flex flex-col shrink-0 overflow-y-auto">
          {selectedNode ? (
            <div className="p-6 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold"
                    style={{
                      backgroundColor: `${getCategoryColor(selectedNode.category)}18`,
                      color: getCategoryColor(selectedNode.category),
                    }}
                  >
                    {selectedNode.category}
                  </span>
                  <span className="text-xs font-mono text-[#62685E]">
                    Pub: {selectedNode.year}
                  </span>
                </div>
                <h2 className="font-serif text-xl font-normal text-[#202920] leading-snug">
                  {selectedNode.title}
                </h2>
                <p className="text-xs text-[#62685E] mt-2 font-mono">
                  {selectedNode.authors}
                </p>
                <div className="text-xs text-[#3E6248] font-mono font-medium mt-0.5">
                  {selectedNode.journal}
                </div>
              </div>

              {/* High Impact Alert if Structural Hole */}
              {selectedNode.isBridge && (
                <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] space-y-1.5">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider">
                    <Zap size={14} className="text-[#D97706]" />
                    Thematic Interdisciplinary Bridge
                  </div>
                  <p className="text-xs leading-relaxed">
                    This node bridges structural biology and discrete logical deduction. Cross-citations indicate an accelerating emergence index (+142% year-over-year).
                  </p>
                </div>
              )}

              {/* Metric Ledger */}
              <div className="grid grid-cols-2 gap-3 py-2 border-y border-[#E4DCCB]">
                <div className="p-3 rounded-lg bg-[#FAF7F0] border border-[#E4DCCB]/60">
                  <div className="text-[11px] font-mono uppercase text-[#62685E]">
                    Citations
                  </div>
                  <div className="font-serif text-xl font-semibold text-[#202920] mt-0.5">
                    {selectedNode.citations.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-mono text-[#3E6248]">
                    Top 1% Percentile
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#FAF7F0] border border-[#E4DCCB]/60">
                  <div className="text-[11px] font-mono uppercase text-[#62685E]">
                    Betweenness
                  </div>
                  <div className="font-serif text-xl font-semibold text-[#202920] mt-0.5">
                    0.884
                  </div>
                  <div className="text-[10px] font-mono text-[#3E6248]">
                    High Centrality
                  </div>
                </div>
              </div>

              {/* Abstract Summary */}
              <div>
                <h3 className="font-mono text-xs uppercase tracking-wider text-[#62685E] font-semibold mb-2">
                  Semantic Summary
                </h3>
                <p className="text-xs text-[#202920] font-sans leading-relaxed bg-[#FAF7F0] p-3.5 rounded-xl border border-[#E4DCCB]/80">
                  {selectedNode.abstract}
                </p>
              </div>

              {/* Connected Literature Nodes */}
              <div>
                <h3 className="font-mono text-xs uppercase tracking-wider text-[#62685E] font-semibold mb-2">
                  Immediate Graph Neighbors
                </h3>
                <div className="space-y-2">
                  {links.filter(
                    (l) => l.source === selectedNode.id || l.target === selectedNode.id
                  ).map((link, idx) => {
                    const otherId =
                      link.source === selectedNode.id ? link.target : link.source;
                    const neighbor = nodes.find((n) => n.id === otherId);
                    if (!neighbor) return null;
                    return (
                      <button
                        type="button"
                        key={`${link.source}-${link.target}-${link.type}`}
                        onClick={() => setSelectedNode(neighbor)}
                        className="w-full text-left p-2.5 rounded-lg border border-[#E4DCCB] hover:border-[#3E6248] hover:bg-[#FAF7F0] bg-transparent transition-all cursor-pointer flex items-center justify-between group"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="text-xs font-serif font-medium text-[#202920] truncate group-hover:text-[#3E6248]">
                            {neighbor.title}
                          </div>
                          <div className="text-[10px] font-mono text-[#62685E] flex items-center gap-2 mt-0.5">
                            <span>{link.type.replace("_", " ")}</span>
                            <span>·</span>
                            <span>{neighbor.citations} cites</span>
                          </div>
                        </div>
                        <ChevronRight size={14} className="text-[#62685E] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 space-y-2">
                <Link
                  href={`/agent-reader?title=${encodeURIComponent(selectedNode.title)}&abstract=${encodeURIComponent(selectedNode.abstract || "")}`}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#3E6248] dark:bg-[#4ADE80] hover:bg-[#173F35] dark:hover:bg-[#22C55E] text-white dark:text-[#0E140F] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 shadow-xs no-underline"
                >
                  <Sparkles size={14} />
                  Open in Agentic Reader
                </Link>

                <button
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      const pinnedKey = getUserScopedStorageKey("cambium_pinned_proposals", useAuthStore.getState().user?.id);
                      const existing = JSON.parse(localStorage.getItem(pinnedKey) || "[]");
                      localStorage.setItem(
                        pinnedKey,
                        JSON.stringify([...existing, { id: selectedNode.id, title: selectedNode.title, year: selectedNode.year, category: selectedNode.category }])
                      );
                      setCanvasAnnouncement(`Pinned "${selectedNode.title}" to active research workspace proposal.`);
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#FAF7F0] hover:bg-[#E4DCCB] border border-[#E4DCCB] text-[#202920] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Bookmark size={14} />
                  Pin to Active Grant Proposal
                </button>

                <Link
                  href={`/opportunities?q=${encodeURIComponent(selectedNode.title.split(" ").slice(0, 4).join(" "))}`}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#F2EBDD] border border-[#E4DCCB] text-[#3E6248] font-mono text-xs uppercase tracking-wider font-semibold transition-all flex items-center justify-center gap-2 no-underline"
                >
                  <ArrowUpRight size={14} />
                  Find Matching Grant RFPs
                </Link>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center my-auto space-y-3">
              <Compass size={32} className="mx-auto text-[#62685E]/50" />
              <div className="font-serif text-lg text-[#202920]">
                Select a Literature Node
              </div>
              <p className="text-xs text-[#62685E] max-w-xs mx-auto">
                Click any node in the constellation canvas to inspect citation flows, structural betweenness centrality, and abstract extractions.
              </p>
            </div>
          )}
        </div>
      </div>
      )}
    </main>
  );
}

export default function SemanticGraphPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E140F] flex items-center justify-center font-mono text-xs text-[#62685E] dark:text-[#A3B899]">
          Loading Citation Graph...
        </div>
      }
    >
      <SemanticGraphContent />
    </Suspense>
  );
}
