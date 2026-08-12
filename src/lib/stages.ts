import { Stage } from "@/types";

export const STAGES: Stage[] = [
  {
    id: "idea",
    label: "Idea",
    color: "#434444",
    bgColor: "#F7F7F7",
    description: "Initial identification — name surfaced, basic thesis forming",
  },
  {
    id: "at-the-glance",
    label: "At-the-Glance",
    color: "#417AC4",
    bgColor: "#EEF4FB",
    description: "Desktop phase — public data review, core checklist scoring",
  },
  {
    id: "deep-dive",
    label: "Deep Dive",
    color: "#9061DA",
    bgColor: "#F3EEFB",
    description: "Primary research phase — proprietary model, management meetings",
  },
  {
    id: "5-interviews",
    label: "5 Interviews Done",
    color: "#8D73BD",
    bgColor: "#F0EDF6",
    description: "Minimum 5 primary research interviews completed",
  },
  {
    id: "ic-ready",
    label: "IC Ready",
    color: "#C9A84C",
    bgColor: "#FBF6EA",
    description: "IC readiness checklist fully complete — ready for committee",
  },
  {
    id: "ic-approved",
    label: "IC Approved",
    color: "#359244",
    bgColor: "#EDF7EF",
    description: "Investment Committee has approved the case",
  },
  {
    id: "building-position",
    label: "Building Position",
    color: "#2C7C2E",
    bgColor: "#EBF5EB",
    description: "Actively acquiring shares",
  },
  {
    id: "target-reached",
    label: "Target Position Reached",
    color: "#00B0F0",
    bgColor: "#E6F7FE",
    description: "Full target stake acquired — holding and monitoring",
  },
  {
    id: "watchlist",
    label: "Watchlist",
    color: "#C9A84C",
    bgColor: "#FBF6EA",
    description: "Waiting for valuation to reach target level",
  },
  {
    id: "activated",
    label: "Activated",
    color: "#D03232",
    bgColor: "#FDF0F0",
    description: "Activist engagement initiated",
  },
  {
    id: "exit",
    label: "Exit",
    color: "#434444",
    bgColor: "#EFEFEF",
    description: "Position closed or decided not to invest",
  },
];

export const STAGE_IDS = STAGES.map((s) => s.id);

const BOTTOM_ROW_IDS = new Set(["watchlist", "activated", "exit"]);
export const TOP_ROW_STAGES = STAGES.filter((s) => !BOTTOM_ROW_IDS.has(s.id));
export const BOTTOM_ROW_STAGES = STAGES.filter((s) => BOTTOM_ROW_IDS.has(s.id));

export const MARKETS = [
  "Vietnam",
  "Indonesia",
  "Philippines",
  "Malaysia",
  "Thailand",
  "Singapore",
  "Overseas Listed",
];

export const FUNDS = ["Endurance Capital VN II", "Endurance Capital III - SEA"];

export const TEAM_MEMBERS = [
  "Christopher B. Beselin",
  "Johan De Geer",
  "Minh Tran",
  "Hoa Trung Nguyen",
  "Huong Nguyen",
  "Fransisca Widjaja",
  "Raymond Hor",
  "Linh Tran",
];

export function getStage(id: string): Stage | undefined {
  return STAGES.find((s) => s.id === id);
}
