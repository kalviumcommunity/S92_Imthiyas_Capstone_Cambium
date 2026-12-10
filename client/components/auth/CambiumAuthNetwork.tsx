"use client";

import React, { useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { CAMBIUM_EASING } from "@/lib/motion/motion-tokens";

interface NetworkNode {
  id: string;
  x: number;
  y: number;
  r: number;
  label: string;
  category: "opportunity" | "scholar" | "publication" | "workspace";
  delay: number;
}

interface NetworkEdge {
  from: string;
  to: string;
  delay: number;
}

const NODES: NetworkNode[] = [
  { id: "n1", x: 185, y: 120, r: 9, label: "Researcher", category: "scholar", delay: 0.12 },
  { id: "n2", x: 315, y: 82, r: 7, label: "Grant Call", category: "opportunity", delay: 0.24 },
  { id: "n3", x: 255, y: 192, r: 6.5, label: "Workspace", category: "workspace", delay: 0.36 },
  { id: "n4", x: 105, y: 185, r: 6, label: "Collaborator", category: "scholar", delay: 0.44 },
  { id: "n5", x: 382, y: 175, r: 7, label: "Journal", category: "publication", delay: 0.52 },
  { id: "n6", x: 155, y: 262, r: 5.5, label: "Citation", category: "publication", delay: 0.6 },
  { id: "n7", x: 332, y: 256, r: 6, label: "Institution", category: "workspace", delay: 0.68 },
  { id: "n8", x: 46, y: 108, r: 5, label: "Fellowship", category: "opportunity", delay: 0.74 },
];

const EDGES: NetworkEdge[] = [
  { from: "n1", to: "n2", delay: 0.35 },
  { from: "n1", to: "n3", delay: 0.45 },
  { from: "n1", to: "n4", delay: 0.52 },
  { from: "n2", to: "n5", delay: 0.6 },
  { from: "n3", to: "n5", delay: 0.68 },
  { from: "n3", to: "n6", delay: 0.76 },
  { from: "n3", to: "n7", delay: 0.84 },
  { from: "n4", to: "n8", delay: 0.9 },
  { from: "n4", to: "n6", delay: 0.96 },
  { from: "n5", to: "n7", delay: 1.04 },
];

const NODE_MAP = Object.fromEntries(NODES.map((n) => [n.id, n]));

/**
 * CambiumAuthNetwork
 * Illustrative scholarly graph rendered in Living Materials tokens.
 * Plays a finite sequential emergence animation (700-1400ms) and settles cleanly,
 * with subtle pointer cluster highlighting and full reduced-motion bypass.
 */
export function CambiumAuthNetwork() {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  const isEdgeHighlighted = (edge: NetworkEdge) =>
    hoveredNodeId !== null && (edge.from === hoveredNodeId || edge.to === hoveredNodeId);

  const isNodeConnected = (nodeId: string) => {
    if (!hoveredNodeId) return false;
    if (nodeId === hoveredNodeId) return true;
    return EDGES.some(
      (edge) =>
        (edge.from === hoveredNodeId && edge.to === nodeId) ||
        (edge.to === hoveredNodeId && edge.from === nodeId),
    );
  };

  return (
    <div
      className="relative w-full max-w-[440px] mx-auto select-none"
      aria-label="Illustrative Cambium scholarly connection diagram"
      role="img"
    >
      <svg
        viewBox="0 0 430 300"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto overflow-visible"
      >
        {/* Subtle calibration rings (static grounding) */}
        <circle
          cx="225"
          cy="170"
          r="118"
          className="stroke-[#E4DCCB] dark:stroke-[#233327]"
          strokeWidth="0.8"
          strokeDasharray="3 5"
          opacity="0.7"
        />
        <circle
          cx="225"
          cy="170"
          r="66"
          className="stroke-[#E4DCCB] dark:stroke-[#233327]"
          strokeWidth="0.8"
          opacity="0.6"
        />

        {/* Connection Edges: finite SVG pathLength draw */}
        {EDGES.map((edge) => {
          const from = NODE_MAP[edge.from];
          const to = NODE_MAP[edge.to];
          const active = isEdgeHighlighted(edge);

          return (
            <m.line
              key={`${edge.from}-${edge.to}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              strokeWidth={active ? "1.8" : "1.1"}
              strokeDasharray="3 4"
              className={
                active
                  ? "stroke-[#3E6248] dark:stroke-[#4ADE80] transition-colors duration-200"
                  : "stroke-[#66866A] dark:stroke-[#66866A] transition-colors duration-200"
              }
              initial={
                prefersReducedMotion
                  ? { pathLength: 1, opacity: 0.45 }
                  : { pathLength: 0, opacity: 0 }
              }
              animate={{
                pathLength: 1,
                opacity: hoveredNodeId ? (active ? 0.92 : 0.22) : 0.48,
              }}
              transition={{
                pathLength: {
                  duration: prefersReducedMotion ? 0 : 0.65,
                  delay: prefersReducedMotion ? 0 : edge.delay,
                  ease: [...CAMBIUM_EASING.livingEaseOut],
                },
                opacity: { duration: 0.25 },
              }}
            />
          );
        })}

        {/* Primary Focal Ring around Researcher Hub */}
        <m.circle
          cx={NODE_MAP.n1.x}
          cy={NODE_MAP.n1.y}
          r={18}
          className="stroke-[#3E6248] dark:stroke-[#4ADE80]"
          strokeWidth="1"
          fill="none"
          initial={prefersReducedMotion ? { opacity: 0.28, scale: 1 } : { opacity: 0, scale: 0.85 }}
          animate={{ opacity: 0.28, scale: 1 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.6,
            delay: prefersReducedMotion ? 0 : 0.95,
            ease: [...CAMBIUM_EASING.botanicalSettle],
          }}
        />

        {/* Nodes: sequential GPU entrance + calm hover cluster highlight */}
        {NODES.map((node) => {
          const highlighted = isNodeConnected(node.id);
          const isHovered = hoveredNodeId === node.id;

          return (
            <m.g
              key={node.id}
              onMouseEnter={() => setHoveredNodeId(node.id)}
              onMouseLeave={() => setHoveredNodeId((prev) => (prev === node.id ? null : prev))}
              className="cursor-default"
              initial={
                prefersReducedMotion
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 8 }
              }
              animate={{
                opacity: hoveredNodeId ? (highlighted ? 1 : 0.45) : 1,
                y: 0,
              }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.45,
                delay: prefersReducedMotion ? 0 : node.delay,
                ease: [...CAMBIUM_EASING.livingEaseOut],
              }}
            >
              {/* Soft outer halo on cluster focus */}
              <circle
                cx={node.x}
                cy={node.y}
                r={node.r + (isHovered ? 8 : 4)}
                className={
                  highlighted
                    ? "fill-[#3E6248]/18 dark:fill-[#4ADE80]/20 transition-all duration-200"
                    : "fill-[#3E6248]/8 dark:fill-[#4ADE80]/10 transition-all duration-200"
                }
              />
              {/* Node core dot */}
              <circle
                cx={node.x}
                cy={node.y}
                r={node.r}
                className={
                  node.id === "n1" || highlighted
                    ? "fill-[#3E6248] dark:fill-[#4ADE80] transition-colors duration-200"
                    : "fill-[#F2EBDD] dark:fill-[#1A261D] stroke-[#3E6248] dark:stroke-[#66866A] transition-colors duration-200"
                }
                strokeWidth={node.id === "n1" ? "0" : "1.5"}
              />
              {/* Stationary readable label */}
              <text
                x={node.x}
                y={node.y + node.r + 15}
                textAnchor="middle"
                className={
                  highlighted
                    ? "fill-[#202920] dark:fill-[#EDEAE2] text-[10px] font-mono font-semibold transition-colors duration-200"
                    : "fill-[#62685E] dark:fill-[#A3B899] text-[9.5px] font-mono font-medium transition-colors duration-200"
                }
              >
                {node.label}
              </text>
            </m.g>
          );
        })}
      </svg>

      {/* Subtle caption clarifying illustrative nature */}
      <p className="mt-1 text-center font-mono text-[10.5px] tracking-wider uppercase text-[#62685E]/80 dark:text-[#A3B899]/80 m-0">
        Illustrative Research Ecosystem · Hover any node to trace connections
      </p>
    </div>
  );
}
