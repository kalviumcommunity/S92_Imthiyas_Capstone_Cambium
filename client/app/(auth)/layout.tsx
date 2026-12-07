import Link from "next/link";
import { ReactNode } from "react";
import CambiumLogo from "@/components/CambiumLogo";
import { ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const NODES = [
  { label: "Scientific ML", x: "15%", y: "16%", dot: "#66866A" },
  { label: "Imthiyas", x: "48%", y: "12%", dot: "#805B43" },
  { label: "Protein Folding", x: "65%", y: "35%", dot: "#3E6248" },
  { label: "Dr. Patel", x: "22%", y: "46%", dot: "#66866A" },
  { label: "Climate Systems", x: "10%", y: "70%", dot: "#3E6248" },
  { label: "Quantum Bio", x: "45%", y: "58%", dot: "#805B43" },
  { label: "Nature, 2026", x: "66%", y: "74%", dot: "#3E6248" },
  { label: "Graph Theory", x: "26%", y: "82%", dot: "#66866A" },
];

const EDGES = [
  [0, 1], [1, 2], [0, 3], [3, 4], [3, 5], [2, 5], [5, 6], [5, 7], [4, 7]
];

function NetworkGraph() {
  return (
    <div className="relative w-full flex-1 min-h-[280px]" aria-hidden="true">
      {/* Background Connected Edges */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none z-0">
        {EDGES.map(([a, b], i) => {
          const na = NODES[a], nb = NODES[b];
          return (
            <g key={i}>
              <line
                x1={na.x} y1={na.y}
                x2={nb.x} y2={nb.y}
                stroke="#66866A"
                strokeOpacity="0.45"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              >
                <animate 
                  attributeName="stroke-dashoffset" 
                  values="8;0" 
                  dur="1.4s" 
                  repeatCount="indefinite" 
                />
              </line>
            </g>
          );
        })}
      </svg>

      {/* Foreground Vertices (Pill Boxes Placed Directly Above Connected Edges) */}
      {NODES.map((node) => (
        <div
          key={node.label}
          className="absolute z-10 select-none cursor-default transition-transform duration-200 hover:scale-105"
          style={{ left: node.x, top: node.y, transform: "translate(-50%,-50%)" }}
        >
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-sans font-medium whitespace-nowrap bg-[#FAF7F0] dark:bg-[#18231B] border border-[#E4DCCB] dark:border-[#233327] text-[#202920] dark:text-[#EDEAE2] shadow-[0_2px_8px_rgba(32,41,32,0.08)] hover:border-[#66866A] dark:hover:border-[#4ADE80] transition-all">
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: node.dot }} />
            {node.label}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100svh] grid grid-cols-1 md:h-[100svh] md:min-h-0 md:grid-cols-2 overflow-hidden bg-[#FAF7F0] dark:bg-[#0E140F] font-sans text-[#202920] dark:text-[#EDEAE2] transition-colors duration-200">
      {/* Left Column — Mineral Sand foundation */}
      <div className="hidden md:flex flex-col justify-between h-full bg-[#F2EBDD] dark:bg-[#131C15] border-r border-[#E4DCCB] dark:border-[#233327] px-8 lg:px-14 py-8 overflow-hidden relative">
        {/* Subtle radial ambient accent */}
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_30%_20%,rgba(102,134,106,0.08)_0%,transparent_60%)]" />

        <div className="w-full max-w-[500px] ml-auto mr-4 lg:mr-8 xl:mr-12 relative z-10">
          <CambiumLogo size="md" href="/" />
        </div>

        <div className="flex flex-col justify-center gap-6 w-full max-w-[500px] ml-auto mr-4 lg:mr-8 xl:mr-12 my-auto py-4 relative z-10">
          <div>
            <p className="text-3xl lg:text-4xl xl:text-[44px] text-[#202920] dark:text-[#EDEAE2] mb-4 font-serif font-normal leading-[1.14] tracking-[-0.02em]">
              Your research world,{" "}
              <em className="italic text-[#3E6248] dark:text-[#4ADE80] font-serif">
                finally
              </em>{" "}
              connected.
            </p>
            <p className="text-[16px] text-[#62685E] dark:text-[#A3B899] font-sans leading-relaxed">
              Build your verified scholarly identity, organize your literature, discover grants and fellowships, and collaborate with researchers worldwide.
            </p>
          </div>

          <NetworkGraph />
        </div>
      </div>

      {/* Right Column (Auth Forms) — Parchment canvas */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-col justify-center min-h-[100svh] md:h-full md:min-h-0 px-6 sm:px-10 lg:px-14 py-8 md:py-5 overflow-y-auto bg-[#FAF7F0] dark:bg-[#0E140F] relative outline-none"
      >
        <div className="absolute top-6 right-6 z-20">
          <ThemeToggle variant="minimal" />
        </div>
        <div className="md:hidden mb-5 w-full max-w-[420px] mx-auto">
          <CambiumLogo size="md" href="/" />
        </div>
        <div className="w-full max-w-[420px] mx-auto md:mx-0 md:mr-auto md:ml-4 lg:md:ml-8 xl:md:ml-12 mb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#62685E] dark:text-[#A3B899] hover:text-[#202920] dark:hover:text-[#EDEAE2] uppercase tracking-wider transition-colors no-underline group"
          >
            <ArrowLeft size={13} className="text-[#3E6248] dark:text-[#4ADE80] transition-transform group-hover:-translate-x-0.5" />
            <span>Back to CAMBIUM RESEARCH</span>
          </Link>
        </div>
        <div className="w-full max-w-[420px] mx-auto md:mx-0 md:mr-auto md:ml-4 lg:md:ml-8 xl:md:ml-12 animate-fade-up">
          {children}
        </div>
      </main>
    </div>
  );
}
